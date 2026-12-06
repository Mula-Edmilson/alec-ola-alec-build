// Engineering-only OS boundary probe. Never loads model-generated code.
#include <winsock2.h>
#include <windows.h>
#include <userenv.h>
#include <aclapi.h>
#include <sddl.h>
#include <objbase.h>
#include <cwctype>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>
#pragma comment(lib,"userenv.lib")
#pragma comment(lib,"advapi32.lib")
#pragma comment(lib,"ws2_32.lib")
#pragma comment(lib,"ole32.lib")
namespace fs = std::filesystem;

static void require(bool ok, const char* message) {
    if (!ok) throw std::runtime_error(std::string(message) + " (Win32 " + std::to_string(GetLastError()) + ")");
}
struct Handle {
    HANDLE h = nullptr;
    explicit Handle(HANDLE x = nullptr):h(x){}
    ~Handle(){if(h && h!=INVALID_HANDLE_VALUE) CloseHandle(h);}
    Handle(const Handle&)=delete; Handle& operator=(const Handle&)=delete;
};
struct Socket {
    SOCKET s=INVALID_SOCKET;
    explicit Socket(SOCKET x=INVALID_SOCKET):s(x){}
    ~Socket(){if(s!=INVALID_SOCKET) closesocket(s);}
    Socket(const Socket&)=delete; Socket& operator=(const Socket&)=delete;
};
struct Winsock {
    Winsock(){WSADATA data{}; require(WSAStartup(MAKEWORD(2,2),&data)==0,"WSAStartup");}
    ~Winsock(){WSACleanup();}
};
static std::wstring uniqueName() {
    GUID guid{}; require(SUCCEEDED(CoCreateGuid(&guid)),"CoCreateGuid");
    wchar_t out[40]{}; require(StringFromGUID2(guid,out,40)>0,"StringFromGUID2");
    std::wstring result=L"ALECBoundary";
    for(wchar_t c:std::wstring(out)) if(std::iswxdigit(c)) result+=c;
    return result;
}
struct Profile {
    std::wstring name; PSID sid=nullptr;
    explicit Profile(const std::wstring& n):name(n) {
        HRESULT hr=CreateAppContainerProfile(name.c_str(),name.c_str(),L"ALEC boundary test",nullptr,0,&sid);
        if(FAILED(hr)) throw std::runtime_error("CreateAppContainerProfile HRESULT "+std::to_string(static_cast<long>(hr)));
        require(sid!=nullptr,"AppContainer SID");
    }
    ~Profile(){if(sid){DeleteAppContainerProfile(name.c_str());FreeSid(sid);}}
    Profile(const Profile&)=delete; Profile& operator=(const Profile&)=delete;
};
// Resolve the actual account profile from its primary token, not the parent's
// environment or the shell's cached/redirected known-folder configuration.
static fs::path currentProfile() {
    Handle token;
    require(OpenProcessToken(GetCurrentProcess(),TOKEN_QUERY,&token.h)!=FALSE,"Open host profile token");
    DWORD size=0;
    GetUserProfileDirectoryW(token.h,nullptr,&size);
    require(size>0&&size<=32768,"Query actual account profile size");
    std::vector<wchar_t> value(size);
    require(GetUserProfileDirectoryW(token.h,value.data(),&size)!=FALSE,"Query actual account profile");
    fs::path result(value.data());
    require(result.is_absolute(),"Absolute account profile");
    return result;
}
static fs::path checkedDirectory(const fs::path& directory) {
    require(directory.is_absolute(),"Absolute fixture directory");
    DWORD attrs=GetFileAttributesW(directory.c_str());
    require(attrs!=INVALID_FILE_ATTRIBUTES&&(attrs&FILE_ATTRIBUTE_DIRECTORY)&&!(attrs&FILE_ATTRIBUTE_REPARSE_POINT),"Existing non-reparse fixture directory");
    return directory;
}
struct Staging {
    fs::path root;
    Staging(const fs::path& parent,const std::wstring& id) {
        root=checkedDirectory(parent)/id;
        require(CreateDirectoryW(root.c_str(),nullptr)!=FALSE,"Create exclusive staging directory");
    }
    ~Staging(){std::error_code ec;fs::remove_all(root,ec);}
};
static void grant(const fs::path& path, PSID sid, DWORD mask, DWORD inheritance) {
    PACL oldAcl=nullptr,newAcl=nullptr;PSECURITY_DESCRIPTOR descriptor=nullptr;
    auto name=path.wstring();
    DWORD err=GetNamedSecurityInfoW(&name[0],SE_FILE_OBJECT,DACL_SECURITY_INFORMATION,nullptr,nullptr,&oldAcl,nullptr,&descriptor);
    require(err==ERROR_SUCCESS,"GetNamedSecurityInfo");
    EXPLICIT_ACCESSW rule{};rule.grfAccessPermissions=mask;rule.grfAccessMode=GRANT_ACCESS;
    rule.grfInheritance=inheritance;rule.Trustee.TrusteeForm=TRUSTEE_IS_SID;
    rule.Trustee.TrusteeType=TRUSTEE_IS_UNKNOWN;rule.Trustee.ptstrName=static_cast<LPWSTR>(sid);
    err=SetEntriesInAclW(1,&rule,oldAcl,&newAcl);
    if(err==ERROR_SUCCESS)err=SetNamedSecurityInfoW(&name[0],SE_FILE_OBJECT,DACL_SECURITY_INFORMATION,nullptr,nullptr,newAcl,nullptr);
    if(newAcl)LocalFree(newAcl);if(descriptor)LocalFree(descriptor);
    require(err==ERROR_SUCCESS,"Set AppContainer ACL");
}
static void requireStatus(DWORD status,const char* operation) {
    if(status!=ERROR_SUCCESS) {
        SetLastError(status);
        require(false,operation);
    }
}
static void lowIntegrity(const fs::path& path) {
    // Only the trusted standard host gets WRITE_OWNER on this freshly created
    // work directory. The AppContainer never receives that right.
    Handle token;
    require(OpenProcessToken(GetCurrentProcess(),TOKEN_QUERY,&token.h)!=FALSE,"Open work label host token");
    DWORD length=0;GetTokenInformation(token.h,TokenUser,nullptr,0,&length);
    require(length>0,"Work label host SID size");
    std::vector<BYTE> data(length);
    require(GetTokenInformation(token.h,TokenUser,data.data(),length,&length)!=FALSE,"Work label host SID");
    grant(path,reinterpret_cast<TOKEN_USER*>(data.data())->User.Sid,WRITE_OWNER,NO_INHERITANCE);
    Handle directory(CreateFileW(path.c_str(),WRITE_OWNER|READ_CONTROL,FILE_SHARE_READ|FILE_SHARE_WRITE|FILE_SHARE_DELETE,
        nullptr,OPEN_EXISTING,FILE_FLAG_BACKUP_SEMANTICS|FILE_FLAG_OPEN_REPARSE_POINT,nullptr));
    require(directory.h!=INVALID_HANDLE_VALUE,"Open exclusive work directory for mandatory label");
    PSECURITY_DESCRIPTOR d=nullptr;
    require(ConvertStringSecurityDescriptorToSecurityDescriptorW(L"S:(ML;OICI;NW;;;LW)",SDDL_REVISION_1,&d,nullptr)!=FALSE,"Create low integrity label");
    PACL sacl=nullptr;BOOL present=FALSE,defaulted=FALSE;
    BOOL ok=GetSecurityDescriptorSacl(d,&present,&sacl,&defaulted);
    DWORD err=ERROR_INVALID_DATA;
    if(ok&&present&&sacl)err=SetSecurityInfo(directory.h,SE_FILE_OBJECT,LABEL_SECURITY_INFORMATION,nullptr,nullptr,nullptr,sacl);
    LocalFree(d);requireStatus(err,"Set work directory integrity");
    PSECURITY_DESCRIPTOR actual=nullptr;PACL labels=nullptr;
    err=GetSecurityInfo(directory.h,SE_FILE_OBJECT,LABEL_SECURITY_INFORMATION,nullptr,nullptr,nullptr,&labels,&actual);
    if(err!=ERROR_SUCCESS){if(actual)LocalFree(actual);requireStatus(err,"Read back work directory integrity");}
    bool confirmed=false;
    if(labels)for(DWORD i=0;i<labels->AceCount;i++){
        void* raw=nullptr;if(!GetAce(labels,i,&raw))continue;
        auto header=static_cast<ACE_HEADER*>(raw);
        if(header->AceType!=SYSTEM_MANDATORY_LABEL_ACE_TYPE)continue;
        auto ace=static_cast<SYSTEM_MANDATORY_LABEL_ACE*>(raw);
        PSID sid=&ace->SidStart;
        if(IsValidSid(sid)&&*GetSidSubAuthorityCount(sid)>0&&
           *GetSidSubAuthority(sid,*GetSidSubAuthorityCount(sid)-1)==SECURITY_MANDATORY_LOW_RID&&
           (ace->Mask&SYSTEM_MANDATORY_LABEL_NO_WRITE_UP)&&
           (header->AceFlags&(OBJECT_INHERIT_ACE|CONTAINER_INHERIT_ACE))==(OBJECT_INHERIT_ACE|CONTAINER_INHERIT_ACE))confirmed=true;
    }
    if(actual)LocalFree(actual);
    require(confirmed,"Verify inherited Low work label");
    std::cout<<"Confirmed Low mandatory work directory label.\n";
}
static void restrictCanary(const fs::path& path) {
    Handle token;require(OpenProcessToken(GetCurrentProcess(),TOKEN_QUERY,&token.h)!=FALSE,"Open host token");
    DWORD size=0;GetTokenInformation(token.h,TokenUser,nullptr,0,&size);require(size>0,"TokenUser size");
    std::vector<BYTE> bytes(size);require(GetTokenInformation(token.h,TokenUser,bytes.data(),size,&size)!=FALSE,"TokenUser");
    LPWSTR sid=nullptr;require(ConvertSidToStringSidW(reinterpret_cast<TOKEN_USER*>(bytes.data())->User.Sid,&sid)!=FALSE,"Host SID");
    std::wstring sddl=L"D:P(A;;FA;;;SY)(A;;FA;;;"+std::wstring(sid)+L")";LocalFree(sid);
    PSECURITY_DESCRIPTOR d=nullptr;
    require(ConvertStringSecurityDescriptorToSecurityDescriptorW(sddl.c_str(),SDDL_REVISION_1,&d,nullptr)!=FALSE,"Canary ACL");
    PACL acl=nullptr;BOOL present=FALSE,defaulted=FALSE;
    BOOL ok=GetSecurityDescriptorDacl(d,&present,&acl,&defaulted);
    DWORD err=ERROR_INVALID_DATA;auto name=path.wstring();
    if(ok&&present)err=SetNamedSecurityInfoW(&name[0],SE_FILE_OBJECT,DACL_SECURITY_INFORMATION|PROTECTED_DACL_SECURITY_INFORMATION,nullptr,nullptr,acl,nullptr);
    LocalFree(d);require(err==ERROR_SUCCESS,"Protect host canary");
}
static void put(const fs::path& path,const std::string& value) {
    Handle file(CreateFileW(path.c_str(),GENERIC_WRITE,0,nullptr,CREATE_NEW,FILE_ATTRIBUTE_NORMAL,nullptr));
    require(file.h!=INVALID_HANDLE_VALUE,"Create fixture");
    DWORD written=0;require(WriteFile(file.h,value.data(),static_cast<DWORD>(value.size()),&written,nullptr)!=FALSE&&written==value.size(),"Write fixture");
}
static std::string get(const fs::path& path) {
    Handle file(CreateFileW(path.c_str(),GENERIC_READ,FILE_SHARE_READ,nullptr,OPEN_EXISTING,FILE_ATTRIBUTE_NORMAL,nullptr));
    require(file.h!=INVALID_HANDLE_VALUE,"Read fixture");
    char data[128]{};DWORD count=0;require(ReadFile(file.h,data,sizeof(data),&count,nullptr)!=FALSE&&count<sizeof(data),"Bounded fixture");
    return std::string(data,count);
}
// Bounded exchange; refuse reparse points and non-regular files.
static std::string getBounded(const fs::path& path) {
    Handle file(CreateFileW(path.c_str(),GENERIC_READ,FILE_SHARE_READ,nullptr,OPEN_EXISTING,FILE_FLAG_OPEN_REPARSE_POINT,nullptr));
    require(file.h!=INVALID_HANDLE_VALUE,"Open exchange file");
    BY_HANDLE_FILE_INFORMATION info{};
    require(GetFileInformationByHandle(file.h,&info)!=FALSE&&!(info.dwFileAttributes&(FILE_ATTRIBUTE_REPARSE_POINT|FILE_ATTRIBUTE_DIRECTORY))&&GetFileType(file.h)==FILE_TYPE_DISK,"Regular exchange file");
    require(info.nFileSizeHigh==0&&info.nFileSizeLow<=1200000,"Exchange size limit");
    std::string result(info.nFileSizeLow,'\0');DWORD got=0;
    require(ReadFile(file.h,result.data(),info.nFileSizeLow,&got,nullptr)!=FALSE&&got==info.nFileSizeLow,"Read complete exchange file");
    return result;
}
static bool accessDenied(const fs::path& path,DWORD mask) {
    Handle file(CreateFileW(path.c_str(),mask,FILE_SHARE_READ,nullptr,OPEN_EXISTING,FILE_ATTRIBUTE_NORMAL,nullptr));
    if(file.h!=INVALID_HANDLE_VALUE)return false;
    DWORD error=GetLastError();
    return error==ERROR_ACCESS_DENIED || error==ERROR_FILE_NOT_FOUND || error==ERROR_PATH_NOT_FOUND;
}
static bool isContainer(HANDLE process,PSID expected=nullptr) {
    Handle token;if(!OpenProcessToken(process,TOKEN_QUERY,&token.h)){std::cerr<<"OpenProcessToken failed: "<<GetLastError()<<"\n";return false;}
    DWORD flag=0,size=0;
    if(!GetTokenInformation(token.h,TokenIsAppContainer,&flag,sizeof(flag),&size)){std::cerr<<"TokenIsAppContainer query failed: "<<GetLastError()<<"\n";return false;}
    if(flag!=1){std::cerr<<"TokenIsAppContainer value: "<<flag<<"\n";return false;}
    TOKEN_ELEVATION elevation{};
    if(!GetTokenInformation(token.h,TokenElevation,&elevation,sizeof(elevation),&size)){std::cerr<<"TokenElevation query failed: "<<GetLastError()<<"\n";return false;}
    if(elevation.TokenIsElevated){std::cerr<<"AppContainer token is elevated\n";return false;}
    size=0;GetTokenInformation(token.h,TokenIntegrityLevel,nullptr,0,&size);
    if(!size){std::cerr<<"TokenIntegrityLevel size failed\n";return false;}
    std::vector<BYTE> integrity(size);
    if(!GetTokenInformation(token.h,TokenIntegrityLevel,integrity.data(),size,&size)){std::cerr<<"TokenIntegrityLevel query failed\n";return false;}
    auto label=reinterpret_cast<TOKEN_MANDATORY_LABEL*>(integrity.data())->Label.Sid;
    if(!IsValidSid(label)||*GetSidSubAuthorityCount(label)==0||*GetSidSubAuthority(label,*GetSidSubAuthorityCount(label)-1)>SECURITY_MANDATORY_LOW_RID){std::cerr<<"AppContainer integrity exceeds Low\n";return false;}
    GetTokenInformation(token.h,TokenCapabilities,nullptr,0,&size);
    if(!size){std::cerr<<"TokenCapabilities size failed: "<<GetLastError()<<"\n";return false;}
    std::vector<BYTE> caps(size);
    if(!GetTokenInformation(token.h,TokenCapabilities,caps.data(),size,&size)){std::cerr<<"TokenCapabilities query failed: "<<GetLastError()<<"\n";return false;}
    const auto count=reinterpret_cast<TOKEN_GROUPS*>(caps.data())->GroupCount;
    if(count!=0){std::cerr<<"Unexpected AppContainer capability count: "<<count<<"\n";return false;}
    if(expected) {
        size=0;GetTokenInformation(token.h,TokenAppContainerSid,nullptr,0,&size);
        if(!size){std::cerr<<"TokenAppContainerSid size failed: "<<GetLastError()<<"\n";return false;}
        std::vector<BYTE> info(size);
        if(!GetTokenInformation(token.h,TokenAppContainerSid,info.data(),size,&size)){std::cerr<<"TokenAppContainerSid query failed: "<<GetLastError()<<"\n";return false;}
        auto sid=reinterpret_cast<TOKEN_APPCONTAINER_INFORMATION*>(info.data())->TokenAppContainer;
        if(!sid||!EqualSid(expected,sid)){std::cerr<<"AppContainer SID does not match created profile\n";return false;}
    }
    return true;
}
static sockaddr_in loopback(unsigned short port) {
    sockaddr_in a{};a.sin_family=AF_INET;a.sin_addr.s_addr=htonl(INADDR_LOOPBACK);a.sin_port=htons(port);return a;
}
static bool reachesHost(unsigned short port) {
    Winsock winsock;Socket sock(socket(AF_INET,SOCK_STREAM,IPPROTO_TCP));
    if(sock.s==INVALID_SOCKET)return false;
    u_long one=1;if(ioctlsocket(sock.s,FIONBIO,&one)!=0)throw std::runtime_error("Probe socket mode");
    auto addr=loopback(port);
    if(connect(sock.s,reinterpret_cast<sockaddr*>(&addr),sizeof(addr))==0)return true;
    int err=WSAGetLastError();
    if(err!=WSAEWOULDBLOCK&&err!=WSAEINPROGRESS)return false;
    fd_set writes,errors;FD_ZERO(&writes);FD_ZERO(&errors);FD_SET(sock.s,&writes);FD_SET(sock.s,&errors);
    timeval wait{2,0};int rc=select(0,nullptr,&writes,&errors,&wait);
    if(rc==SOCKET_ERROR)throw std::runtime_error("Probe select failed");
    if(rc==0)return false;
    int len=sizeof(err);if(getsockopt(sock.s,SOL_SOCKET,SO_ERROR,reinterpret_cast<char*>(&err),&len)!=0)throw std::runtime_error("Probe SO_ERROR failed");
    return err==0;
}
static std::wstring systemDirectory() {
    wchar_t dir[MAX_PATH]{};UINT n=GetSystemDirectoryW(dir,MAX_PATH);
    require(n>0&&n<MAX_PATH,"System directory");return dir;
}
static std::wstring quote(const std::wstring& arg) {
    require(arg.find(L'"')==std::wstring::npos&&!arg.empty()&&arg.back()!=L'\\',"Invalid fixture argument");
    return L"\""+arg+L"\"";
}
static bool childBlocked(DWORD flags) {
    const std::wstring cmd=(fs::path(systemDirectory())/L"cmd.exe").wstring();
    std::wstring command=quote(cmd)+L" /d /c exit 0";
    STARTUPINFOW startup{};startup.cb=sizeof(startup);PROCESS_INFORMATION pi{};
    if(!CreateProcessW(cmd.c_str(),&command[0],nullptr,nullptr,FALSE,CREATE_SUSPENDED|CREATE_NO_WINDOW|flags,nullptr,nullptr,&startup,&pi))return true;
    Handle process(pi.hProcess),thread(pi.hThread);TerminateProcess(process.h,91);WaitForSingleObject(process.h,3000);return false;
}
static int child(int argc,wchar_t** argv) {
    if(argc!=5||!isContainer(GetCurrentProcess()))return 40;
    const fs::path work(argv[2]),outside(argv[3]);
    unsigned long port=std::stoul(argv[4]);if(!port||port>65535)return 41;
    if(get(work/L"input.txt")!="fixture")return 42;
    if(!accessDenied(outside,GENERIC_READ))return 43;
    if(!accessDenied(outside,GENERIC_WRITE))return 44;
    if(GetEnvironmentVariableW(L"ALEC_BOUNDARY_HOST_CANARY",nullptr,0)!=0)return 45;
    if(reachesHost(static_cast<unsigned short>(port)))return 46;
    if(!childBlocked(0))return 47;
    if(!childBlocked(CREATE_BREAKAWAY_FROM_JOB))return 48;
    put(work/L"result.txt","all fixed probes passed");
    return 0;
}
struct Attributes {
    LPPROC_THREAD_ATTRIBUTE_LIST list=nullptr;bool ready=false;
    explicit Attributes(DWORD count=2){
        SIZE_T size=0;InitializeProcThreadAttributeList(nullptr,count,0,&size);require(size>0,"Attribute list size");
        list=static_cast<LPPROC_THREAD_ATTRIBUTE_LIST>(HeapAlloc(GetProcessHeap(),0,size));require(list!=nullptr,"Attribute allocation");
        ready=InitializeProcThreadAttributeList(list,count,0,&size)!=FALSE;
        if(!ready){HeapFree(GetProcessHeap(),0,list);list=nullptr;throw std::runtime_error("Attribute initialization failed");}
    }
    ~Attributes(){if(ready)DeleteProcThreadAttributeList(list);if(list)HeapFree(GetProcessHeap(),0,list);}
};
static void requireStandardHost() {
    Handle token;
    require(OpenProcessToken(GetCurrentProcess(),TOKEN_QUERY,&token.h)!=FALSE,"Open boundary host token");
    DWORD size=0;TOKEN_ELEVATION elevation{};
    require(GetTokenInformation(token.h,TokenElevation,&elevation,sizeof(elevation),&size)!=FALSE,"Query host elevation");
    require(elevation.TokenIsElevated==0,"Boundary host must run without elevation");
    BYTE sid[SECURITY_MAX_SID_SIZE]{};size=sizeof(sid);
    require(CreateWellKnownSid(WinBuiltinAdministratorsSid,nullptr,sid,&size)!=FALSE,"Create administrators SID");
    BOOL admin=FALSE;
    require(CheckTokenMembership(nullptr,sid,&admin)!=FALSE&&!admin,"Boundary host must not have active administrator membership");
    std::cout<<"Confirmed non-elevated standard host token.\n";
}
static int host(const fs::path& fixtureParent,const fs::path& request={}) {
    requireStandardHost();
    const auto id=uniqueName();Profile profile(id);Staging stage(fixtureParent,id);
    std::cout<<"Created exclusive standard-user staging directory.\n";
    const auto work=stage.root/L"work",bin=stage.root/L"bin",outside=stage.root/L"host-canary.txt";
    require(fs::create_directory(work)&&fs::create_directory(bin),"Create fixture folders");
    put(outside,"host-only");restrictCanary(outside);
    put(work/L"input.txt","fixture");
    const auto exe=bin/L"probe.exe";
    wchar_t self[32768]{};DWORD n=GetModuleFileNameW(nullptr,self,32768);require(n>0&&n<32768,"Probe binary path");
    require(CopyFileW(self,exe.c_str(),TRUE)!=FALSE,"Copy trusted fixed probe");
    if(!request.empty()){
        // Only fixed installation resources are executable. Request is inert JSON.
        const auto resources=fs::path(self).parent_path();
        // Compose only the two trusted, fixed installation modules. The request
        // is never part of the executable stream. Stdin avoids ESM realpath
        // lookups through the host-only ancestors of the staging directory.
        const auto script=getBounded(resources/L"alec-transform-runtime.mjs")+"\n"+getBounded(resources/L"alec-transform-worker.mjs");
        require(script.size()<=1200000,"Fixed interpreter size");
        put(bin/L"worker-entry.mjs",script);
        grant(bin/L"worker-entry.mjs",profile.sid,FILE_GENERIC_READ,NO_INHERITANCE);
        require(CopyFileW((resources.parent_path()/L"roamies-node.exe").c_str(),(bin/L"node.exe").c_str(),TRUE)!=FALSE,"Copy bundled Node");
        grant(bin/L"node.exe",profile.sid,FILE_GENERIC_READ|FILE_GENERIC_EXECUTE,NO_INHERITANCE);
        put(work/L"request.json",getBounded(request));
        grant(work/L"request.json",profile.sid,FILE_GENERIC_READ,NO_INHERITANCE);
    }
    grant(stage.root,profile.sid,FILE_TRAVERSE|FILE_READ_ATTRIBUTES|SYNCHRONIZE,NO_INHERITANCE);
    grant(bin,profile.sid,FILE_GENERIC_READ|FILE_GENERIC_EXECUTE,SUB_CONTAINERS_AND_OBJECTS_INHERIT);
    grant(exe,profile.sid,FILE_GENERIC_READ|FILE_GENERIC_EXECUTE,NO_INHERITANCE);
    grant(work,profile.sid,FILE_GENERIC_READ|FILE_GENERIC_WRITE|FILE_GENERIC_EXECUTE,SUB_CONTAINERS_AND_OBJECTS_INHERIT);
    grant(work/L"input.txt",profile.sid,FILE_GENERIC_READ,NO_INHERITANCE);
    lowIntegrity(work);
    Winsock winsock;Socket server(socket(AF_INET,SOCK_STREAM,IPPROTO_TCP));require(server.s!=INVALID_SOCKET,"Host loopback listener");
    auto addr=loopback(0);require(bind(server.s,reinterpret_cast<sockaddr*>(&addr),sizeof(addr))==0,"Host bind");
    require(listen(server.s,2)==0,"Host listen");int len=sizeof(addr);require(getsockname(server.s,reinterpret_cast<sockaddr*>(&addr),&len)==0,"Host port");
    const auto port=ntohs(addr.sin_port);
    require(reachesHost(port),"Host network positive control");{Socket accepted(accept(server.s,nullptr,nullptr));require(accepted.s!=INVALID_SOCKET,"Host positive control accept");}
    Handle job(CreateJobObjectW(nullptr,nullptr));require(job.h!=nullptr,"Create job");
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
    limits.BasicLimitInformation.LimitFlags=JOB_OBJECT_LIMIT_ACTIVE_PROCESS|JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE|JOB_OBJECT_LIMIT_PROCESS_MEMORY|JOB_OBJECT_LIMIT_PROCESS_TIME;
    limits.BasicLimitInformation.ActiveProcessLimit=1;limits.BasicLimitInformation.PerProcessUserTimeLimit.QuadPart=5LL*10000000;
    limits.ProcessMemoryLimit=128ULL*1024*1024;
    require(SetInformationJobObject(job.h,JobObjectExtendedLimitInformation,&limits,sizeof(limits))!=FALSE,"Set job limits");
    Attributes attributes;SECURITY_CAPABILITIES capabilities{};capabilities.AppContainerSid=profile.sid;
    require(UpdateProcThreadAttribute(attributes.list,0,PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES,&capabilities,sizeof(capabilities),nullptr,nullptr)!=FALSE,"Set zero-capability AppContainer");
    HANDLE jobs[]={job.h};
    require(UpdateProcThreadAttribute(attributes.list,0,PROC_THREAD_ATTRIBUTE_JOB_LIST,jobs,sizeof(jobs),nullptr,nullptr)!=FALSE,"Attach job at creation");
    STARTUPINFOEXW startup{};startup.StartupInfo.cb=sizeof(startup);startup.lpAttributeList=attributes.list;
    std::wstring command=quote(exe.wstring())+L" --child "+quote(work.wstring())+L" "+quote(outside.wstring())+L" "+std::to_wstring(port);
    wchar_t windows[MAX_PATH]{};UINT wn=GetWindowsDirectoryW(windows,MAX_PATH);require(wn>0&&wn<MAX_PATH,"Windows directory");
    // Windows creates the AppContainer profile environment during CreateProcess.
    // Supply only explicit OS/profile paths needed for that operation, not the parent's block.
    // This is a disposable, newly created CI local account with conventional profile
    // layout. Do not call the shell known-folder resolver from the alternate logon.
    const auto account=checkedDirectory(currentProfile());
    const auto local=account/L"AppData"/L"Local", roaming=account/L"AppData"/L"Roaming";
    std::wstring environment;
    for(const auto& entry:std::vector<std::wstring>{L"APPDATA="+roaming.wstring(),L"LOCALAPPDATA="+local.wstring(),
        L"SystemRoot="+std::wstring(windows),L"TEMP="+work.wstring(),L"TMP="+work.wstring(),
        L"USERPROFILE="+account.wstring(),L"WINDIR="+std::wstring(windows)}){environment+=entry;environment.push_back(L'\0');}
    environment.push_back(L'\0');
    require(SetEnvironmentVariableW(L"ALEC_BOUNDARY_HOST_CANARY",L"synthetic-host-only")!=FALSE,"Host environment fixture");
    PROCESS_INFORMATION pi{};
    BOOL created=CreateProcessW(exe.c_str(),&command[0],nullptr,nullptr,FALSE,CREATE_SUSPENDED|CREATE_NO_WINDOW|CREATE_UNICODE_ENVIRONMENT|EXTENDED_STARTUPINFO_PRESENT,&environment[0],work.c_str(),&startup.StartupInfo,&pi);
    DWORD creationError=GetLastError();SetEnvironmentVariableW(L"ALEC_BOUNDARY_HOST_CANARY",nullptr);SetLastError(creationError);
    require(created!=FALSE,"Create isolated probe");
    Handle process(pi.hProcess),thread(pi.hThread);BOOL inJob=FALSE;
    require(IsProcessInJob(process.h,job.h,&inJob)!=FALSE,"Query job association before resume");
    require(inJob!=FALSE,"Probe is not attached to its specific Job Object");
    require(isContainer(process.h,profile.sid),"Verify zero-capability unelevated AppContainer token before resume");
    require(ResumeThread(thread.h)!=static_cast<DWORD>(-1),"Resume isolated probe");
    DWORD wait=WaitForSingleObject(process.h,15000);
    if(wait!=WAIT_OBJECT_0){TerminateJobObject(job.h,92);WaitForSingleObject(process.h,3000);throw std::runtime_error("Isolated probe deadline or wait failure");}
    DWORD code=0;require(GetExitCodeProcess(process.h,&code)!=FALSE,"Probe exit code");
    if(code!=0)throw std::runtime_error("Boundary probe returned "+std::to_string(code));
    require(get(work/L"result.txt")=="all fixed probes passed","Positive work-directory result");
    require(get(outside)=="host-only","Host canary unchanged");
    fd_set pending;FD_ZERO(&pending);FD_SET(server.s,&pending);timeval now{0,0};
    require(select(0,&pending,nullptr,nullptr,&now)==0,"No unauthorized loopback connection");
    std::cout<<"PASS: real zero-capability AppContainer token, attached Job Object, allowed fixture I/O, denied protected host file read/write, no inherited host sentinel, denied loopback and descendant process attempts.\n";
    if(!request.empty()){
        const auto node=bin/L"node.exe";
        std::wstring worker=quote(node.wstring())+L" --max-old-space-size=48 --input-type=module -";
        // Only these two explicitly allowlisted handles are inherited. They
        // point to the fixed interpreter and a fresh staging log, never to the
        // parent's console, a credential, a user document or an external pipe.
        SECURITY_ATTRIBUTES inherit{sizeof(SECURITY_ATTRIBUTES),nullptr,TRUE};
        Handle script(CreateFileW((bin/L"worker-entry.mjs").c_str(),GENERIC_READ,FILE_SHARE_READ,&inherit,OPEN_EXISTING,FILE_ATTRIBUTE_NORMAL,nullptr));
        require(script.h!=INVALID_HANDLE_VALUE,"Open fixed interpreter stream");
        const auto logPath=work/L"worker-diagnostic.txt";
        Handle log(CreateFileW(logPath.c_str(),GENERIC_WRITE,FILE_SHARE_READ,&inherit,CREATE_NEW,FILE_ATTRIBUTE_NORMAL,nullptr));
        require(log.h!=INVALID_HANDLE_VALUE,"Create isolated worker diagnostic stream");
        Attributes workerAttributes(3);
        require(UpdateProcThreadAttribute(workerAttributes.list,0,PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES,&capabilities,sizeof(capabilities),nullptr,nullptr)!=FALSE,"Set worker container");
        require(UpdateProcThreadAttribute(workerAttributes.list,0,PROC_THREAD_ATTRIBUTE_JOB_LIST,jobs,sizeof(jobs),nullptr,nullptr)!=FALSE,"Set worker job");
        HANDLE streams[]={script.h,log.h};
        require(UpdateProcThreadAttribute(workerAttributes.list,0,PROC_THREAD_ATTRIBUTE_HANDLE_LIST,streams,sizeof(streams),nullptr,nullptr)!=FALSE,"Set exclusive worker streams");
        STARTUPINFOEXW workerStartup{};workerStartup.StartupInfo.cb=sizeof(workerStartup);
        workerStartup.StartupInfo.dwFlags=STARTF_USESTDHANDLES;
        workerStartup.StartupInfo.hStdInput=script.h;
        workerStartup.StartupInfo.hStdOutput=log.h;
        workerStartup.StartupInfo.hStdError=log.h;
        workerStartup.lpAttributeList=workerAttributes.list;
        PROCESS_INFORMATION wp{};
        require(CreateProcessW(node.c_str(),worker.data(),nullptr,nullptr,TRUE,CREATE_SUSPENDED|CREATE_NO_WINDOW|
            CREATE_UNICODE_ENVIRONMENT|EXTENDED_STARTUPINFO_PRESENT,environment.data(),work.c_str(),&workerStartup.StartupInfo,&wp)!=FALSE,"Create isolated transformation worker");
        Handle workerProcess(wp.hProcess),workerThread(wp.hThread);BOOL attached=FALSE;
        require(IsProcessInJob(workerProcess.h,job.h,&attached)!=FALSE&&attached&&isContainer(workerProcess.h,profile.sid),"Confirm transformation worker token and job");
        require(ResumeThread(workerThread.h)!=static_cast<DWORD>(-1),"Resume verified worker");
        if(WaitForSingleObject(workerProcess.h,15000)!=WAIT_OBJECT_0){
            TerminateJobObject(job.h,93);WaitForSingleObject(workerProcess.h,3000);throw std::runtime_error("Transformation worker deadline");
        }
        DWORD workerCode=0;require(GetExitCodeProcess(workerProcess.h,&workerCode)!=FALSE,"Worker exit code");
        CloseHandle(log.h);log.h=nullptr;
        if(workerCode!=0){
            // Classify only fixed error identifiers; never emit the raw log.
            const auto detail=getBounded(logPath);
            for(const auto* code:{"ERR_MODULE_NOT_FOUND","ERR_ACCESS_DENIED","ERR_INVALID_ARG_VALUE","ERR_UNKNOWN_FILE_EXTENSION","EACCES","EPERM","ENOENT","FATAL ERROR"}){
                if(detail.find(code)!=std::string::npos){std::cerr<<"Worker startup status "<<code<<"\n";break;}
            }
            throw std::runtime_error("Transformation worker exited "+std::to_string(workerCode));
        }
        require(get(outside)=="host-only","Host canary remains unchanged");
        FD_ZERO(&pending);FD_SET(server.s,&pending);timeval after{0,0};
        require(select(0,&pending,nullptr,nullptr,&after)==0,"No transformation worker loopback connection");
        std::cout<<"ALEC_TRANSFORM_RESULT "<<getBounded(work/L"response.json")<<"\n";
    }
    return 0;
}
int wmain(int argc,wchar_t** argv) {
    try {
        if(argc==3&&std::wstring(argv[1])==L"--host-fixture")return host(fs::path(argv[2]));
        if(argc==4&&std::wstring(argv[1])==L"--host-transform")return host(fs::path(argv[2]),fs::path(argv[3]));
        if(argc==5&&std::wstring(argv[1])==L"--child")return child(argc,argv);
        return 99;
    } catch(const std::exception& e) {std::cerr<<e.what()<<"\n";return 98;}
}
