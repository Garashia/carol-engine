#include "llm.hpp"
#include "json.hpp"
#include <algorithm>
#include <cerrno>
#include <cstdlib>
#include <fcntl.h>
#include <sys/socket.h>
#include <sys/wait.h>
#include <unistd.h>

namespace carol::llm {
namespace {
using std::string;
using json::Value;
constexpr std::size_t maxReply = 4 * 1024 * 1024;

void require(bool ok, const string& message) {
    if (!ok) throw std::runtime_error(message);
}

struct Endpoint {
    string url, keyEnv;
};

Endpoint endpoint(const Config& c) {
    const string letters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const auto word = letters + "_0123456789";
    require(!c.model.empty() && c.model.size() <= 256 &&
            c.model.find_first_not_of(word + (c.driver == "gemini" ? ".-" : ".-:/+@")) == string::npos,
            "invalid model ID");
    require(c.keyEnv.empty() || (c.keyEnv.size() <= 128 && c.keyEnv.find_first_of(letters + "_") == 0 &&
            c.keyEnv.find_first_not_of(word) == string::npos), "expected an environment variable name");
    if (c.driver == "openai" || c.driver == "gemini" || c.driver == "anthropic") {
        require(c.base.empty(), "official API drivers have a fixed endpoint");
        if (c.driver == "openai") return {"https://api.openai.com/v1/responses",
                                          c.keyEnv.empty() ? "OPENAI_API_KEY" : c.keyEnv};
        if (c.driver == "anthropic") return {"https://api.anthropic.com/v1/messages",
                                             c.keyEnv.empty() ? "ANTHROPIC_API_KEY" : c.keyEnv};
        return {"https://generativelanguage.googleapis.com/v1beta/models/" + c.model + ":generateContent",
                c.keyEnv.empty() ? "GEMINI_API_KEY" : c.keyEnv};
    }

    const bool remote = c.driver == "openai-compatible";
    const bool ollama = c.driver == "ollama";
    require(remote || ollama || c.driver == "openai-local", "unknown LLM driver");
    require(!remote || (!c.base.empty() && !c.keyEnv.empty()),
            "openai-compatible requires an explicit HTTPS --base and --key-env");
    string base = c.base;
    if (base.empty()) base = ollama ? "http://127.0.0.1:11434" : "http://127.0.0.1:1234/v1";
    const bool tls = base.rfind("https://", 0) == 0;
    require(base.size() <= 1024 && (tls || (!remote && base.rfind("http://", 0) == 0)),
            "use HTTPS, or HTTP on loopback");
    const auto start = tls ? 8u : 7u;
    require(base.size() > start, "missing LLM host");
    if (base.back() == '/') base.pop_back();
    const auto slash = base.find('/', start);
    auto authority = base.substr(start, slash - start);
    const string path = slash == string::npos ? "" : base.substr(slash);
    const auto colon = authority.find(':', authority.rfind("[::1]", 0) == 0 ? 5 : 0);
    if (colon != string::npos) {
        const auto port = authority.substr(colon + 1);
        require(!port.empty() && port.size() <= 5 && port.find_first_not_of("0123456789") == string::npos &&
                std::stoi(port) >= 1 && std::stoi(port) <= 65535, "invalid LLM port");
    }
    const string host = authority.substr(0, colon);
    require(path.find_first_not_of(word + "./-") == string::npos && path.find("..") == string::npos,
            "use a plain base path without a query or fragment");
    if (remote) {
        require(!host.empty() && host.find_first_not_of(letters + "0123456789.-") == string::npos,
                "use an HTTPS base URL without credentials, query or fragment");
    } else {
        require(host == "127.0.0.1" || host == "[::1]" || host == "localhost",
                "local drivers connect only to 127.0.0.1, localhost or [::1]");
        require(path.empty() || (!ollama && path.size() >= 3 && path.compare(path.size()-3, 3, "/v1") == 0),
                "unexpected local base path");
        if (host == "localhost") base.replace(start, host.size(), "127.0.0.1");
        if (!ollama && path.empty()) base += "/v1";
    }
    return {base + (ollama ? "/api/chat" : "/chat/completions"), c.keyEnv};
}

string payload(const Config& c, const string& prompt, const string& schema) {
    const string input = quote_json(prompt);
    if (c.driver == "gemini")
        return R"({"contents":[{"role":"user","parts":[{"text":)" + input + "}]}]}";
    const string model = R"({"model":)" + quote_json(c.model);
    if (c.driver == "openai") return model + R"(,"store":false,"input":)" + input + "}";
    string options;
    if (!schema.empty()) {
        require(c.driver == "ollama" || c.driver == "openai-local", "structured delegation is local only");
        if (c.driver == "ollama")
            options = R"(,"options":{"temperature":0},"format":)" + schema;
        else options = R"(,"temperature":0,"response_format":{"type":"json_schema","json_schema":{"name":"carol","strict":true,"schema":)" + schema + "}}";
    }
    return model + options + (c.driver == "anthropic" ? R"(,"max_tokens":8192)" : "") +
        R"(,"stream":false,"messages":[{"role":"user","content":)" + input + "}]}";
}

// curl reads configuration exclusively from stdin. Do not put the prompt or the
// API key in argv, a file, verbose diagnostics or the serialized job.
string request(const Config& c, const Endpoint& ep, const string& prompt, const string& schema) {
    require(!prompt.empty() && prompt.size() <= maxReply, "empty or oversized LLM prompt");
    string config;
    if (!ep.keyEnv.empty()) {
        const char* value = std::getenv(ep.keyEnv.c_str());
        require(value && *value, "set the " + ep.keyEnv + " environment variable");
        const string key(value);
        require(key.size() <= 8192 && std::all_of(key.begin(), key.end(), [](unsigned char ch) {
            return ch > 32 && ch < 127 && ch != '"' && ch != '\\';
        }), "invalid API key characters");
        const string prefix = c.driver == "gemini" ? "x-goog-api-key: " : "Authorization: Bearer ";
        config += "header = " + quote_json(prefix + key) + "\n";
    }
    if (c.driver == "anthropic") config += "header = \"anthropic-version: 2026-10-21\"\n";
    config += "data-binary = " + quote_json(payload(c, prompt, schema)) + "\n";
    // curl 8.2+ limits one input line to 10 MiB, including escaping.
    require(config.size() < 10 * 1024 * 1024, "encoded LLM request is too large");
    return config;
}

string post(const Endpoint& ep, const string& config) {
    int sockets[2];
    require(socketpair(AF_UNIX, SOCK_STREAM, 0, sockets) == 0, "cannot create curl channel");
#ifdef MSG_NOSIGNAL
    const int flags = MSG_NOSIGNAL;
#else
    // Older macOS SDKs use a socket option rather than a send flag.
    const int flags = 0, on = 1;
    if (setsockopt(sockets[0], SOL_SOCKET, SO_NOSIGPIPE, &on, sizeof(on)) != 0) {
        close(sockets[0]);
        close(sockets[1]);
        throw std::runtime_error("cannot configure curl channel");
    }
#endif
    const auto child = fork();
    if (!child) {
        close(sockets[0]);
        const int quiet = open("/dev/null", O_WRONLY);
        if (dup2(sockets[1], STDIN_FILENO) < 0 || dup2(sockets[1], STDOUT_FILENO) < 0 ||
            quiet < 0 || dup2(quiet, STDERR_FILENO) < 0) _exit(126);
        if (sockets[1] > 2) close(sockets[1]);
        if (quiet > 2) close(quiet);
        if (!ep.keyEnv.empty()) unsetenv(ep.keyEnv.c_str());
        // -q disables curlrc. No redirects, proxy, globbing, retries or shell.
        execlp("curl", "curl", "-q", "--silent", "--globoff", "--noproxy", "*",
               "--proto", "=http,https", "--connect-timeout", "10", "--max-time", "180",
               "--max-filesize", "4194304", "--header", "Content-Type: application/json",
               "--write-out", "%{http_code}", "--config", "-", "--url", ep.url.c_str(),
               static_cast<char*>(nullptr));
        _exit(127);
    }
    close(sockets[1]);
    if (child < 0) {
        close(sockets[0]);
        throw std::runtime_error("cannot start curl");
    }
    const int fd = sockets[0];
    std::size_t sent = 0;
    while (sent < config.size()) {
        auto n = send(fd, config.data() + sent, config.size() - sent, flags);
        if (n < 0 && errno == EINTR) continue;
        if (n <= 0) break;
        sent += static_cast<std::size_t>(n);
    }
    shutdown(fd, SHUT_WR);
    string bytes;
    char buf[8192];
    bool eof = false;
    while (bytes.size() <= maxReply + 3) {
        auto n = read(fd, buf, sizeof buf);
        if (n < 0 && errno == EINTR) continue;
        if (n <= 0) { eof = n == 0; break; }
        bytes.append(buf, static_cast<std::size_t>(n));
    }
    close(fd);
    int status = 0;
    pid_t waited;
    do { waited = waitpid(child, &status, 0); } while (waited < 0 && errno == EINTR);
    require(waited == child && WIFEXITED(status), "curl interrupted");
    const int code = WEXITSTATUS(status);
    require(code != 127, "curl not found on PATH");
    require(code == 0, "LLM request failed (curl exit " + std::to_string(code) + ")");
    require(eof && sent == config.size() && bytes.size() >= 3, "incomplete or oversized LLM response");
    const auto http = bytes.substr(bytes.size() - 3);
    require(http.find_first_not_of("0123456789") == string::npos, "missing HTTP status");
    require(http[0] == '2', "LLM request failed (HTTP " + http + ")");
    bytes.resize(bytes.size() - 3);
    return bytes;
}

const Value& first(const Value& obj, const char* field) {
    const auto& values = obj.at(field, Value::Array).items;
    require(!values.empty(), "no LLM result");
    return values.front();
}

void checkStop(const Value& obj, const string& key, const string& normal) {
    if (obj.fields.count(key)) require(obj.text(key) == normal, "LLM output blocked or truncated");
}

string extract(const string& driver, const Value& result) {
    string text;
    const auto err = result.fields.find("error");
    require(err == result.fields.end() || (err->second.kind == Value::Literal && err->second.raw == "null"),
            "LLM returned an error");
    if (driver == "openai") {
        checkStop(result, "status", "completed");
        for (const auto& item : result.at("output", Value::Array).items) {
            if (item.text("type") != "message") continue;
            for (const auto& block : item.at("content", Value::Array).items)
                if (block.text("type") == "output_text") text += block.text("text");
        }
    } else if (driver == "anthropic") {
        checkStop(result, "stop_reason", "end_turn");
        for (const auto& block : result.at("content", Value::Array).items)
            if (block.text("type") == "text") text += block.text("text");
    } else if (driver == "gemini") {
        const auto& candidate = first(result, "candidates");
        checkStop(candidate, "finishReason", "STOP");
        for (const auto& part : candidate.at("content", Value::Object).at("parts", Value::Array).items) {
            if (part.fields.count("thought") && part.at("thought", Value::Literal).raw == "true") continue;
            if (part.fields.count("text")) text += part.text("text");
        }
    } else {
        const auto& turn = driver == "ollama" ? result : first(result, "choices");
        if (driver == "ollama" && turn.fields.count("done"))
            require(turn.at("done", Value::Literal).raw == "true", "incomplete Ollama response");
        checkStop(turn, driver == "ollama" ? "done_reason" : "finish_reason", "stop");
        text = turn.at("message", Value::Object).text("content");
    }
    require(text.find_first_not_of(" \r\n\t") != string::npos &&
            std::none_of(text.begin(), text.end(), [](unsigned char ch) {
                return (ch < 32 && ch != '\n' && ch != '\t' && ch != '\r') || ch == 127;
            }),
            "LLM returned no usable text");
    return text;
}
} // namespace

void validate(const Config& config) { (void)endpoint(config); }

std::string generate(const Config& config, const std::string& prompt, const std::string& schema) {
    const auto ep = endpoint(config);
    const auto bytes = post(ep, request(config, ep, prompt, schema));
    const auto text = extract(config.driver, json::parse(bytes));
    if (!ep.keyEnv.empty()) {
        const auto* key = std::getenv(ep.keyEnv.c_str());
        require(!key || string(key).size() < 8 || text.find(key) == string::npos,
                "LLM echoed a credential");
    }
    return text;
}
} // namespace carol::llm
