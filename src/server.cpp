// Minimal loopback-only editor server. No command execution or Git credentials over HTTP.
#include "carol.hpp"
#include <arpa/inet.h>
#include <cerrno>
#include <csignal>
#include <cstring>
#include <iostream>
#include <map>
#include <poll.h>
#include <sstream>
#include <stdexcept>
#include <sys/socket.h>
#include <unistd.h>

namespace carol {
namespace {
using std::string;
namespace fs = std::filesystem;
struct ClientError {
    string status, message;
};
void guard(bool ok, const char* status = "400 Bad Request", const char* why = "Malformed request") {
    if (!ok) throw ClientError{status, why};
}

string lower(string s) {
    for (auto& c : s) if (c >= 'A' && c <= 'Z') c += 'a' - 'A';
    return s;
}
string etag(const string& data) {
    return "\"" + std::to_string(std::hash<string>{}(data)) + "\"";
}

void sendAll(int fd, const string& s) {
    for (std::size_t pos = 0; pos < s.size();) {
        auto n = send(fd, s.data()+pos, s.size()-pos, 0);
        if (n < 0 && errno == EINTR) continue;
        if (n <= 0) break;
        pos += static_cast<std::size_t>(n);
    }
}
void respond(int fd, const string& code, const string& data, string mime = "application/json",
             string tag = "", bool head = false) {
    string header = "HTTP/1.1 " + code + "\r\nContent-Type: " + mime +
        "\r\nCache-Control: no-store\r\nConnection: close\r\nX-Content-Type-Options: nosniff"
        "\r\nCross-Origin-Resource-Policy: same-origin\r\nX-Frame-Options: DENY\r\n";
    if (!tag.empty()) header += "ETag: " + tag + "\r\n";
    sendAll(fd, header + "Content-Length: " + std::to_string(data.size()) + "\r\n\r\n");
    if (!head) sendAll(fd, data);
}

string decode(string uri) {
    string result;
    auto hex = [](char c) {
        if (c >= '0' && c <= '9') return c - '0';
        if (c >= 'a' && c <= 'f') return c - 'a' + 10;
        if (c >= 'A' && c <= 'F') return c - 'A' + 10;
        return -1;
    };
    for (size_t i = 0; i < uri.size(); ++i) {
        char c = uri[i];
        if (c == '%') {
            guard(i+2 < uri.size());
            int a = hex(uri[i+1]), b = hex(uri[i+2]);
            guard(a >= 0 && b >= 0);
            c = static_cast<char>(16*a+b); i += 2;
        }
        guard(static_cast<unsigned char>(c) >= 32 && c != '\\');
        result += c;
    }
    return result;
}
string mime(const Path& file) {
    static const std::map<string,string> types{
        {".html","text/html; charset=utf-8"}, {".js","text/javascript"}, {".mjs","text/javascript"},
        {".css","text/css"}, {".json","application/json"}, {".wasm","application/wasm"},
        {".lua","text/plain"}, {".png","image/png"}, {".jpg","image/jpeg"}, {".jpeg","image/jpeg"},
        {".webp","image/webp"}, {".svg","image/svg+xml"}, {".avif","image/avif"}, {".gif","image/gif"},
        {".glb","model/gltf-binary"}, {".gltf","model/gltf+json"}, {".mp3","audio/mpeg"},
        {".ogg","audio/ogg"}, {".wav","audio/wav"}, {".woff2","font/woff2"}, {".mp4","video/mp4"}
    };
    auto it = types.find(lower(file.extension()));
    return it == types.end() ? "application/octet-stream" : it->second;
}

void handle(int fd, int port, bool preview) {
    string raw;
    auto receive = [&] {
        char buf[8192];
        auto n = recv(fd, buf, sizeof buf, 0);
        guard(n > 0);
        raw.append(buf, static_cast<size_t>(n));
    };
    auto end = string::npos;
    while ((end = raw.find("\r\n\r\n")) == string::npos) {
        guard(raw.size() < 16384);
        receive();
    }
    guard(end < 16384);
    std::istringstream lines(raw.substr(0, end));
    string method, request, version, line, extra;
    std::getline(lines, line);
    std::istringstream requestLine(line);
    guard(bool(requestLine >> method >> request >> version) && !(requestLine >> extra) &&
          (version == "HTTP/1.1" || version == "HTTP/1.0") && request.front() == '/');
    std::map<string,string> h;
    while (std::getline(lines, line)) {
        if (!line.empty() && line.back() == '\r') line.pop_back();
        auto colon = line.find(':');
        guard(colon != string::npos && colon != 0);
        auto key = lower(line.substr(0, colon));
        auto start = line.find_first_not_of(" \t", colon+1);
        guard(!h.count(key));
        h[key] = start == string::npos ? "" : line.substr(start);
    }
    const string suffix = port == 80 ? "" : ":" + std::to_string(port);
    const auto& host = h["host"];
    guard(host == "127.0.0.1" + suffix || host == "localhost" + suffix, "403 Forbidden", "Loopback only");
    guard(!h.count("transfer-encoding"));
    const string uri = decode(request.substr(0, request.find('?')));
    if (!preview && uri == "/api/scene" && (method == "PUT" || method == "PATCH")) {
        guard(h["origin"] == "http://" + host, "403 Forbidden", "Expected same-origin request");
        auto type = lower(h["content-type"]);
        guard(type.substr(0, type.find(';')) == "application/json", "415 Unsupported Media Type", "JSON required");
        auto size = h["content-length"];
        guard(!size.empty() && size.size() <= 10 && size.find_first_not_of("0123456789") == string::npos);
        auto length = std::stoull(size);
        guard(length <= max_scene_bytes, "413 Payload Too Large", "Scene exceeds 2 MiB");
        while (raw.size() < end+4+length) receive();
        auto bytes = raw.substr(end+4, length);
        guard(!fs::is_symlink("web"), "403 Forbidden", "Unsafe root");
        guard(method != "PATCH" || h.count("if-match"),
              "428 Precondition Required", "PATCH requires the current scene ETag");
        string before;
        if (h.count("if-match")) {
            before = read_file("web/scene.json", max_scene_bytes);
            guard(etag(before) == h["if-match"],
                  "412 Precondition Failed", "Scene changed on disk. Export your edits before reloading.");
        }
        try {
            if (method == "PATCH") bytes = patch_scene(before, bytes);
            else validate_scene(bytes);
        }
        catch (const std::exception& e) { throw ClientError{"422 Unprocessable Content", e.what()}; }
        write_atomic("web/scene.json", bytes);
        respond(fd, "200 OK", "{\"ok\":true}", "application/json", etag(bytes));
        return;
    }
    guard(method == "GET" || method == "HEAD", "405 Method Not Allowed", "Read-only route");
    if (!preview && uri == "/api/pipeline") {
        respond(fd, "200 OK", pipeline_json(), "application/json", "", method == "HEAD");
        return;
    }
    Path file(preview ? "dist" : "web");
    Path rel(uri == "/" ? "index.html" : uri.substr(1));
    if (!preview && uri=="/" && fs::exists("web/world.json")) rel="world.html";
    guard(!rel.is_absolute() && !fs::is_symlink(file), "403 Forbidden", "Unsafe path");
    for (const auto& part : rel) {
        guard(!part.empty() && part.string().front() != '.', "403 Forbidden", "Unsafe path");
        file /= part;
        guard(!fs::is_symlink(file), "403 Forbidden", "Symlinks disabled");
    }
    guard(fs::is_regular_file(file), "404 Not Found", "File not found");
    auto bytes = read_file(file);
    respond(fd, "200 OK", bytes, mime(file), uri == "/scene.json" ? etag(bytes) : "", method == "HEAD");
}
} // namespace

int serve(int port, bool preview) {
    std::signal(SIGPIPE, SIG_IGN);
    int listener = socket(AF_INET, SOCK_STREAM, 0);
    if (listener < 0) throw std::runtime_error("cannot open socket");
    const int one = 1;
    setsockopt(listener, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_port = htons(static_cast<uint16_t>(port));
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    if (bind(listener, reinterpret_cast<sockaddr*>(&addr), sizeof addr) < 0 || listen(listener, 32) < 0)
        throw std::runtime_error(std::string("cannot listen: ") + std::strerror(errno));
    std::cout << "Carol · " << (preview ? "game" : "editor")
              << "  http://127.0.0.1:" << port << "/  (Ctrl+C to stop)\n" << std::flush;
    // Poll pending sockets so browser preconnects cannot block the editor.
    std::vector<pollfd> pending{{listener, POLLIN, 0}};
    while (true) {
        int ready = poll(pending.data(), pending.size(), 5000);
        if (ready < 0 && errno == EINTR) continue;
        if (ready < 0) throw std::runtime_error("poll failed");
        for (size_t i = pending.size()-1; i > 0; --i) {
            if (ready && !pending[i].revents) continue;
            const int fd = pending[i].fd;
            if (pending[i].revents & POLLIN) {
                try { handle(fd, port, preview); }
                catch (const ClientError& issue) {
                    respond(fd, issue.status, "{\"error\":" + quote_json(issue.message) + "}");
                } catch (const std::exception& e) {
                    std::cerr << e.what() << '\n';
                    respond(fd, "500 Internal Server Error", "{\"error\":\"Local file error\"}");
                }
            }
            close(fd);
            pending.erase(pending.begin()+i);
        }
        if (pending.front().revents & POLLIN) {
            int fd = accept(listener, nullptr, nullptr);
            if (fd < 0) continue;
            if (pending.size() > 64) { close(fd); continue; }
            timeval timeout{3,0};
            setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &timeout, sizeof timeout);
            setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &timeout, sizeof timeout);
            pending.push_back({fd, POLLIN, 0});
        }
    }
}
} // namespace carol
