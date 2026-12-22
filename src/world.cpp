#include "world.hpp"
#include "json.hpp"
#include <iostream>
#include <regex>
#include <sstream>
namespace carol {
namespace {
using V = json::Value;
namespace fs = std::filesystem;
// One entry per stable ID. The CLI and the validator use the same field table.
const V types = json::parse(R"({
 "material":{"color":"hex","emission":"hex","metalness":"unit","roughness":"unit","feed":"@camera"},
 "mesh":{"position":"vec3","rotation":"vec3","size":"positive3","shape":"box|sphere|cylinder","model":"id","material":"@material","solid":"bool","lod":"positive","farModel":"id","farShape":"box|sphere|cylinder"},
 "player":{"position":"vec3","size":"positive3","material":"@material","speed":"positive","sprint":"positive","turn":"positive","controls":"wasd|arrows|both"},
 "camera":{"position":"vec3","target":"vec3","follow":"@player","mode":"fixed|first|chase","fov":"fov","view":"rect","screen":"bool","resolution":"pixels","bloom":"gain","vignette":"unit","mono":"unit","exposure":"gain"},
 "light":{"kind":"ambient|directional|point","position":"vec3","color":"hex","intensity":"gain","range":"positive"},
 "ui":{"text":"text","at":"pair","color":"hex","action":"pause|camera|sprint","camera":"@camera","binding":"position|fps|camera"}
})");
void expect(bool ok,const std::string& msg) {
    if (!ok) throw std::runtime_error(msg);
}
bool id_ok(const std::string& s) {
    static const std::regex name("[A-Za-z0-9_-]{1,128}");
    return std::regex_match(s,name) && s!="__proto__" && s!="constructor" && s!="prototype";
}
bool num(const V& v,double low,double high) {
    return v.kind==V::Number && std::stod(v.raw)>=low && std::stod(v.raw)<=high;
}
bool matches(const V& v,const std::string& rule,const V& doc) {
    const auto& s=v.raw;
    if(rule=="bool") return v.kind==V::Literal && s!="null";
    if(rule=="positive") return num(v,.001,100000);
    if(rule=="gain") return num(v,0,100);
    if(rule=="unit") return num(v,0,1);
    if(rule=="fov") return num(v,5,160);
    if(rule=="pixels") return num(v,32,2048) && s.find_first_not_of("0123456789")==std::string::npos;
    if(rule=="vec3" || rule=="positive3" || rule=="rect" || rule=="pair") {
        const bool normalized=rule=="rect" || rule=="pair";
        if(v.kind!=V::Array || v.items.size()!=(rule=="rect"?4:rule=="pair"?2:3)) return false;
        for(auto& n:v.items)
            if(!num(n,normalized?0:rule=="positive3"?.001:-100000,normalized?1:100000)) return false;
        if(rule=="rect") for(int i=0;i<2;i++) {
            double w=std::stod(v.items[i+2].raw);
            if(w<=0 || w+std::stod(v.items[i].raw)>1.000001) return false;
        }
        return true;
    }
    if(v.kind!=V::Text) return false;
    if(rule=="text") return s.size()<=512;
    if(rule=="id") return id_ok(s);
    if(rule=="hex") return std::regex_match(s,std::regex("#[a-fA-F0-9]{6}"));
    if(rule.front()=='@') {
        auto it=doc.fields.find(s);
        return it!=doc.fields.end() && it->second.text("type")==rule.substr(1);
    }
    std::istringstream choices(rule);
    for(std::string choice;std::getline(choices,choice,'|');) if(choice==s) return true;
    return false;
}
void validate(const V& doc,const Path& root) {
    expect(doc.kind==V::Object,"world must be an object keyed by ID");
    int screens=0, players=0, cameras=0;
    for(auto& [id,node]:doc.fields) {
        expect(id_ok(id) && node.fields.count("type") && node.fields.at("type").kind==V::Text,id+": invalid ID or missing type");
        auto type=node.text("type");
        expect(types.fields.count(type),id+".type: unknown component");
        auto& allowed=types.fields.at(type).fields;
        auto& f=node.fields;
        for(auto& [k,v]:f) {
            if(k=="type") continue;
            auto path=id+"."+k;
            expect(allowed.count(k),path+": unknown field");
            auto rule=allowed.at(k).raw;
            expect(matches(v,rule,doc),path+": expected "+rule);
            if(k=="model" || k=="farModel") {
                auto dir=root/"web/assets/models";
                auto file=dir/(v.raw+".glb");
                expect(!fs::is_symlink(dir.parent_path()) && !fs::is_symlink(dir) &&
                       !fs::is_symlink(file) && fs::is_regular_file(file),path+": missing model "+v.raw);
            }
        }
        if(type=="player") players++;
        if(type=="camera") {
            cameras++;
            if(!f.count("screen") || f.at("screen").raw=="true") screens++;
            if(f.count("mode") && node.text("mode")!="fixed")
                expect(f.count("follow"),id+".follow: player required");
        }
        if(type=="ui" && f.count("action") && node.text("action")=="camera")
            expect(f.count("camera"),id+".camera: required");
        if(type=="mesh") {
            expect(!(f.count("model") && f.count("shape")),id+": choose model or shape");
            expect(!(f.count("farModel") && f.count("farShape")),id+": choose farModel or farShape");
            expect(f.count("lod") || !(f.count("farModel") || f.count("farShape")),id+".lod: required");
        }
    }
    expect(players<=1 && screens>0 && cameras<=12,"expected 0-1 players, 1-12 cameras and a screen camera");
}
std::string pretty(const V& doc) {
    std::string out="{\n";
    for(auto& [id,node]:doc.fields) {
        if(out.size()>2) out+=",\n";
        out+="  "+quote_json(id)+": "+node.dump();
    }
    return out+"\n}\n";
}
const Path file="web/world.json";
void save(const V& doc,const Path& root,bool dry) {
    validate(doc,root);
    auto bytes=pretty(doc);
    expect(bytes.size()<=max_scene_bytes,"world exceeds 2 MiB");
    if(!dry) write_atomic(root/file,bytes);
    else std::cout<<bytes;
}
}
bool check_world(const Path& root) {
    expect(!fs::is_symlink(root/"web"),"unsafe web directory");
    if(!fs::exists(fs::symlink_status(root/file))) return false;
    validate(json::parse(read_file(root/file,max_scene_bytes)),root);
    for(auto name:{"world.html","world.js"})
        expect(!read_file(root/"web"/name).empty(),"missing 3D runtime");
    return true;
}
void init_world(const Path& root) {
    expect(!fs::is_symlink(root/"web") && !fs::exists(fs::symlink_status(root/file)),"unsafe web directory or world already exists");
    save(json::parse(read_file(root/"examples/world.json",max_scene_bytes)),root,false);
}
std::string world_schema() { return types.dump(); }
void patch_world(const Path& root,const std::string& bytes,bool dry) {
    expect(!fs::is_symlink(root/"web"),"unsafe web directory");
    auto doc=json::parse(read_file(root/file,max_scene_bytes));
    expect(bytes.size()<=max_scene_bytes,"patch too large");
    auto patch=json::parse(bytes);
    expect(patch.kind==V::Object,"expected patch object");
    for(auto& [id,node]:patch.fields) {
        if(node.raw=="null" && node.kind==V::Literal) {
            expect(doc.fields.erase(id),id+": no such ID"); continue;
        }
        expect(node.kind==V::Object,id+": expected object or null");
        auto& dest=doc.fields[id];
        for(auto& [k,v]:node.fields) {
            if(v.kind==V::Literal && v.raw=="null") dest.fields.erase(k);
            else dest.fields[k]=v;
        }
    }
    save(doc,root,dry);
}
int world(const Args& a) {
    try {
        const std::string usage="carol world init | schema | get [ID] | check | patch JSON|- [--dry-run]";
        if(a.empty() || a==Args{"--help"}) { std::cout<<usage<<"\n"; return 0; }
        if(a==Args{"schema"}) { std::cout<<types.dump()<<"\n"; return 0; }
        if(a==Args{"init"}) init_world(".");
        else {
            expect(!fs::is_symlink("web"),"unsafe web directory");
            auto doc=json::parse(read_file(file,max_scene_bytes));
            if(a==Args{"check"}) check_world(".");
            else if(a[0]=="get" && a.size()<=2) {
                std::cout<<(a.size()==1?pretty(doc):doc.at(a[1],V::Object).dump()+"\n");return 0;
            } else {
                expect(a[0]=="patch" && (a.size()==2 || (a.size()==3 && a[2]=="--dry-run")),usage);
                std::string bytes=a[1];
                if(bytes=="-") {
                    bytes.resize(max_scene_bytes+1);
                    std::cin.read(bytes.data(),bytes.size());
                    bytes.resize(std::cin.gcount());
                }
                patch_world(".",bytes,a.size()==3);
                if(a.size()==3) return 0;
            }
        }
        std::cout<<"{\"ok\":true}\n";return 0;
    } catch(const std::exception& e) {
        std::cerr<<"{\"ok\":false,\"error\":"<<quote_json(e.what())<<"}\n";return 1;
    }
}
}
