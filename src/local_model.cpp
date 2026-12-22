#include "local_model.hpp"
#include <arpa/inet.h>
#include <cerrno>
#include <chrono>
#include <csignal>
#include <cstdlib>
#include <fcntl.h>
#include <fstream>
#include <iostream>
#include <sys/file.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <unistd.h>

namespace carol {
namespace {
namespace fs = std::filesystem;
using std::string;
using std::to_string;
using Clock = std::chrono::steady_clock;
const Path state = ".carol/local-model";
const char* usage = "carol model inspect FILE.gguf | start FILE.gguf [--port PORT] [--context N] | status | stop"
                    "\ncarol model discover [--base URL] | connect NAME MODEL --base URL [--driver DRIVER]";

void require(bool ok,const string& msg) {
    if (!ok) throw std::runtime_error(msg);
}
struct FD {
    int fd;
    explicit FD(int n):fd(n) { require(n>=0,"cannot open local model descriptor"); }
    ~FD() { close(fd); }
};
int integer(const string& s,int lo,int hi) {
    require(!s.empty() && s.size()<=7 && s.find_first_not_of("0123456789")==string::npos,usage);
    int n=std::stoi(s);
    require(n>=lo && n<=hi,usage);
    return n;
}

// Limit inspection to the 24-byte GGUF header. Never read or output the tokenizer.
string inspect(const Path& file) {
    require(file.extension()==".gguf" && fs::is_regular_file(fs::symlink_status(file)),
            "expected a local regular .gguf file");
    unsigned char bytes[24];
    std::ifstream in(file,std::ios::binary);
    require(in.read(reinterpret_cast<char*>(bytes),sizeof bytes).good(),"truncated GGUF");
    auto word=[&](int i,int width) {
        uint64_t value=0;
        for(int j=0;j<width;j++) value |= uint64_t(bytes[i+j]) << (8*j);
        return value;
    };
    auto version=word(4,4),tensors=word(8,8),metadata=word(16,8);
    auto size=fs::file_size(file);
    require(word(0,4)==0x46554747 && (version==2 || version==3) &&
            tensors && tensors<=size/24 && metadata<=size/12 && size>24,
            "expected little-endian GGUF v2 or v3 with tensors");
    return "\"file\":"+quote_json(fs::canonical(file).string())+",\"bytes\":"+to_string(size)+
           ",\"version\":"+to_string(version)+",\"tensors\":"+to_string(tensors)+
           ",\"metadata\":"+to_string(metadata);
}

sockaddr_in address(int port) {
    sockaddr_in a{};
    a.sin_family=AF_INET;
    a.sin_addr.s_addr=htonl(INADDR_LOOPBACK);
    a.sin_port=htons(port);
    return a;
}
int free_port(int requested) {
    FD probe(socket(AF_INET,SOCK_STREAM,0));
    auto a=address(requested);
    socklen_t size=sizeof a;
    require(bind(probe.fd,reinterpret_cast<sockaddr*>(&a),size)==0 &&
            getsockname(probe.fd,reinterpret_cast<sockaddr*>(&a),&size)==0,"loopback port unavailable");
    return ntohs(a.sin_port);
}
bool ready(int port) {
    FD probe(socket(AF_INET,SOCK_STREAM,0));
    auto a=address(port);
    timeval timeout{0,250000};
    setsockopt(probe.fd,SOL_SOCKET,SO_RCVTIMEO,&timeout,sizeof timeout);
    setsockopt(probe.fd,SOL_SOCKET,SO_SNDTIMEO,&timeout,sizeof timeout);
    if(connect(probe.fd,reinterpret_cast<sockaddr*>(&a),sizeof a)) return false;
    const string request="GET /health HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n";
    if(send(probe.fd,request.data(),request.size(),0)!=static_cast<ssize_t>(request.size())) return false;
    char response[13];
    return recv(probe.fd,response,sizeof response,MSG_WAITALL)==sizeof response &&
           string(response+8,5)==" 200 ";
}

bool exited(pid_t pid) {
    int status;
    auto result=waitpid(pid,&status,WNOHANG);
    return result==pid || (result<0 && errno==ECHILD);
}
void stop_child(pid_t pid) {
    if(exited(pid)) return;
    kill(pid,SIGTERM);
    for(int i=0;i<60;i++) {
        if(exited(pid)) return;
        usleep(50000);
    }
    kill(pid,SIGKILL);
    while(waitpid(pid,nullptr,0)<0 && errno==EINTR) {}
}

// The supervisor holds an advisory lock and signals only its own unreaped child.
// No command reads an arbitrary PID from disk or forwards API credentials.
void supervise(const Args& args,const string& fields,int port,int lock) {
    require(setsid()>=0,"cannot detach");
    std::signal(SIGPIPE,SIG_IGN);
    FD sink(open("/dev/null",O_RDWR));
    for(int i=0;i<=2;i++) require(dup2(sink.fd,i)>=0,"cannot detach stdio");
    long maxfd=sysconf(_SC_OPEN_MAX);
    for(int fd=3;fd<maxfd;fd++) if(fd!=lock && fd!=sink.fd) close(fd);
    auto pid=fork();
    require(pid>=0,"cannot start llama-server");
    if(!pid) {
        std::vector<char*> argv,env;
        Args safe;
        for(auto key:{"PATH","LD_LIBRARY_PATH","DYLD_LIBRARY_PATH","CUDA_VISIBLE_DEVICES","TMPDIR"})
            if(auto value=std::getenv(key)) safe.push_back(string(key)+"="+value);
        for(auto& a:safe) env.push_back(a.data());
        env.push_back(nullptr);
        for(auto& a:args) argv.push_back(const_cast<char*>(a.c_str()));
        argv.push_back(nullptr);
        close(sink.fd);
        execve(argv.front(),argv.data(),env.data());
        _exit(127);
    }
    try {
        auto deadline=Clock::now()+std::chrono::seconds(60);
        bool serving=false;
        while(!exited(pid)) {
            if(fs::exists(fs::symlink_status(state/"stop"))) break;
            if(!serving) {
                if(Clock::now()>=deadline) break;
                if(ready(port)) {
                    write_atomic(state/"ready","{\"running\":true,\"pid\":"+to_string(pid)+","+fields+"}");
                    serving=true;
                }
            }
            usleep(150000);
        }
    } catch(...) { stop_child(pid); throw; }
    stop_child(pid);
}

Path executable() {
    if(auto name=std::getenv("CAROL_LLAMA_SERVER")) {
        require(fs::is_regular_file(name) && !access(name,X_OK),"invalid CAROL_LLAMA_SERVER");
        return fs::absolute(name);
    }
    string path=std::getenv("PATH")?std::getenv("PATH"):"";
    for(size_t start=0;start<path.size();) {
        auto end=path.find(':',start);
        Path dir=path.substr(start,end-start),file=dir/"llama-server";
        if(dir.is_absolute() && fs::is_regular_file(file) && !access(file.c_str(),X_OK)) return file;
        if(end==string::npos) break;
        start=end+1;
    }
    throw std::runtime_error("install llama-server on PATH or set CAROL_LLAMA_SERVER");
}

string run(const Args& a) {
    if(a.size()==2 && a[0]=="inspect") return "{"+inspect(fs::absolute(a[1]))+"}";
    require(a==Args{"stop"} || a==Args{"status"} ||
            (a.size()>=2 && a[0]=="start" && a.size()%2==0),usage);
    require(!fs::is_symlink(".carol"),"unsafe .carol directory");
    fs::create_directory(".carol");
    struct stat st{};
    if(mkdir(state.c_str(),0700)) require(errno==EEXIST,"cannot create local model directory");
    require(!lstat(state.c_str(),&st) && S_ISDIR(st.st_mode) && st.st_uid==geteuid() &&
            !(st.st_mode&077),"expected private .carol/local-model directory");
    FD lock(open((state/"lock").c_str(),O_NOFOLLOW|O_CREAT|O_RDWR|O_CLOEXEC,0600));
    auto idle=[&] {
        if(!flock(lock.fd,LOCK_EX|LOCK_NB)) return true;
        require(errno==EWOULDBLOCK,"cannot lock local model");
        return false;
    };
    const bool free=idle();
    const string stopped="{\"running\":false}";
    auto status=state/"ready", stop=state/"stop";
    if(a[0]=="status") {
        if(free) return stopped;
        return fs::exists(status)?read_file(status,16384):"{\"running\":false,\"loading\":true}";
    }
    if(a[0]=="stop") {
        if(free) return stopped;
        write_atomic(stop,"stop");
        for(int i=0;i<100;i++) {
            if(idle()) return stopped;
            usleep(50000);
        }
        throw std::runtime_error("stop timed out");
    }
    require(free,"a project model is already running");
    auto file=fs::absolute(a[1]);
    auto info=inspect(file);
    file=fs::canonical(file);
    int port=0,context=8192;
    for(size_t i=2;i<a.size();i+=2) {
        if(a[i]=="--port") port=integer(a[i+1],1,65535);
        else if(a[i]=="--context") context=integer(a[i+1],512,262144);
        else throw std::runtime_error(usage);
    }
    port=free_port(port);
    auto p=to_string(port);
    const Args args{executable().string(),"-m",file.string(),"-a","carol-local","-c",to_string(context),
                    "-np","1","--offline","--no-webui","--temp","0","--host","127.0.0.1","--port",p};
    info+=",\"port\":"+p+",\"base\":\"http://127.0.0.1:"+p+"/v1\",\"model\":\"carol-local\",\"context\":"+to_string(context);
    fs::remove(status);
    fs::remove(stop);
    auto pid=fork();
    require(pid>=0,"cannot start model supervisor");
    if(!pid) {
        try { supervise(args,info,port,lock.fd); } catch(...) {}
        _exit(0);
    }
    for(int i=0;i<650;i++) {
        require(!exited(pid),"llama-server failed or did not pass /health within 60 seconds");
        if(fs::exists(status)) return read_file(status,16384);
        usleep(100000);
    }
    write_atomic(stop,"stop");
    throw std::runtime_error("model startup timed out");
}
}
int local_model(const Args& args) {
    if(args.empty() || args==Args{"--help"}) { std::cout<<usage<<"\n"; return 0; }
    try { std::cout<<run(args)<<"\n"; return 0; }
    catch(const std::exception& e) {
        std::cerr<<"{\"error\":"<<quote_json(e.what())<<"}\n"; return 1;
    }
}
}
