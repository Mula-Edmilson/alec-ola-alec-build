// Windows release host independently verifies the Node runtime and brain
// before executing either. The digest reference is compiled into the native EXE.
// A different trusted engineering build may replace this reference; a skill may not.
#[cfg(windows)]
use sha2::{Digest,Sha256};
#[cfg(windows)]
use std::{fs,io::{self,Read},path::Path};
#[cfg(windows)]
include!(concat!(env!("OUT_DIR"),"/alec-trust-reference.rs"));
#[cfg(windows)]
fn lock_and_hash_regular(path:&Path)->io::Result<(fs::File,String)>{
    use std::os::windows::fs::{MetadataExt,OpenOptionsExt};
    let before=fs::symlink_metadata(path)?;
    if !before.is_file() || before.file_attributes() & 0x400 != 0 || before.len()==0 || before.len()>256*1024*1024{
        return Err(io::Error::new(io::ErrorKind::InvalidData,"untrusted runtime file"));
    }
    // FILE_SHARE_READ only: refuse concurrent writers and deletion of the final file.
    // FILE_FLAG_OPEN_REPARSE_POINT: inspect the object itself, not its target.
    let mut file=fs::OpenOptions::new().read(true).share_mode(1).custom_flags(0x00200000).open(path)?;
    let meta=file.metadata()?;
    if !meta.is_file() || meta.len()!=before.len() || meta.file_attributes() & 0x400 != 0 {
        return Err(io::Error::new(io::ErrorKind::InvalidData,"runtime file changed"));
    }
    let mut sha=Sha256::new();
    let mut buffer=[0u8;65536];
    let mut total=0u64;
    loop{
        let n=file.read(&mut buffer)?;
        if n==0{break;}
        total+=n as u64;
        if total>256*1024*1024{return Err(io::Error::new(io::ErrorKind::InvalidData,"runtime file limit"));}
        sha.update(&buffer[..n]);
    }
    let after=file.metadata()?;
    if total!=meta.len()||after.len()!=meta.len()||after.last_write_time()!=meta.last_write_time(){
        return Err(io::Error::new(io::ErrorKind::InvalidData,"runtime file changed"));
    }
    Ok((file,format!("{:x}",sha.finalize())))
}
#[cfg(windows)]
fn lock_verified(path:&Path,expected:&str)->io::Result<fs::File>{
    let (file,digest)=lock_and_hash_regular(path)?;
    if digest!=expected{
        return Err(io::Error::new(io::ErrorKind::InvalidData,"runtime digest mismatch"));
    }
    Ok(file)
}
#[cfg(all(windows,test))]
fn matches(path:&Path,expected:&str)->bool{
    lock_verified(path,expected).is_ok()
}
#[cfg(windows)]
pub struct RuntimeGuard{
    _node:fs::File,
    _script:fs::File,
    _sandbox:[fs::File;3],
}
#[cfg(windows)]
pub fn verify_locked(node:&Path,script:&Path)->io::Result<RuntimeGuard>{
    let sandbox=node.parent().ok_or_else(||io::Error::new(io::ErrorKind::InvalidInput,"missing runtime directory"))?.join("sandbox-runtime");
    let meta=fs::symlink_metadata(&sandbox)?;
    use std::os::windows::fs::MetadataExt;
    if !meta.is_dir()||meta.file_attributes() & 0x400 != 0 {
        return Err(io::Error::new(io::ErrorKind::InvalidData,"untrusted sandbox directory"));
    }
    let node=lock_verified(node,ALEC_NODE_SHA256)?;
    let script=lock_verified(script,ALEC_SIDEKICK_SHA256)?;
    let components=lock_sandbox(&sandbox,[ALEC_SANDBOX_HOST_SHA256,ALEC_SANDBOX_WORKER_SHA256,ALEC_SANDBOX_RUNTIME_SHA256])?;
    Ok(RuntimeGuard{_node:node,_script:script,_sandbox:components})
}
#[cfg(windows)]
fn lock_sandbox(folder:&Path,expected:[&str;3])->io::Result<[fs::File;3]>{
    Ok([
        lock_verified(&folder.join("alec-sandbox-host.exe"),expected[0])?,
        lock_verified(&folder.join("alec-transform-worker.mjs"),expected[1])?,
        lock_verified(&folder.join("alec-transform-runtime.mjs"),expected[2])?,
    ])
}
#[cfg(all(windows,test))]
mod tests{
    use super::*;
    #[test]
    fn checks_actual_bytes_and_refuses_missing_or_adulterated_runtime(){
        let dir=std::env::temp_dir().join(format!("alec-native-trust-{}-{}",std::process::id(),
            std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        fs::create_dir(&dir).unwrap();
        let p=dir.join("runtime.mjs");
        fs::write(&p,b"abc").unwrap();
        let expected="ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
        assert!(matches(&p,expected));
        let guard=lock_verified(&p,expected).unwrap();
        assert_eq!(fs::read(&p).unwrap(),b"abc");
        assert!(fs::write(&p,b"abd").is_err(),"writer must not enter during verified launch");
        assert!(fs::remove_file(&p).is_err(),"delete must not enter during verified launch");
        drop(guard);
        fs::write(&p,b"abd").unwrap();
        assert!(!matches(&p,expected));
        fs::remove_file(&p).unwrap();
        assert!(!matches(&p,expected));
        fs::remove_dir(&dir).unwrap();
        assert_eq!(ALEC_NODE_SHA256.len(),64);
        assert_eq!(ALEC_SIDEKICK_SHA256.len(),64);
        for digest in [ALEC_SANDBOX_HOST_SHA256,ALEC_SANDBOX_WORKER_SHA256,ALEC_SANDBOX_RUNTIME_SHA256]{assert_eq!(digest.len(),64);}
    }
    #[test]
    fn native_sandbox_reference_refuses_missing_or_tampered_component(){
        let dir=std::env::temp_dir().join(format!("alec-native-sandbox-{}-{}",std::process::id(),
            std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        fs::create_dir(&dir).unwrap();
        for name in ["alec-sandbox-host.exe","alec-transform-worker.mjs","alec-transform-runtime.mjs"]{
            fs::write(dir.join(name),b"abc").unwrap();
        }
        let digest="ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
        let handles=lock_sandbox(&dir,[digest;3]).unwrap();
        let target=dir.join("alec-transform-worker.mjs");
        assert!(fs::write(&target,b"abd").is_err());drop(handles);
        fs::write(&target,b"abd").unwrap();
        assert!(lock_sandbox(&dir,[digest;3]).is_err());
        fs::remove_file(&target).unwrap();
        assert!(lock_sandbox(&dir,[digest;3]).is_err());
        fs::remove_dir_all(&dir).unwrap();
    }
}


// HKLM policy is independent of inherited environment variables. A standard
// user cannot delete an administrator-provisioned policy. Missing key permits
// legacy mode only on installations where Guardian was never provisioned.
#[cfg(windows)]
pub fn guardian_policy()->io::Result<Option<String>>{
    use std::{ffi::c_void,ptr};
    type Hkey=*mut c_void;
    #[link(name="advapi32")]
    extern "system" {
        fn RegOpenKeyExW(h:Hkey,sub:*const u16,options:u32,access:u32,out:*mut Hkey)->i32;
        fn RegGetValueW(h:Hkey,sub:*const u16,name:*const u16,flags:u32,kind:*mut u32,data:*mut c_void,size:*mut u32)->i32;
        fn RegCloseKey(h:Hkey)->i32;
    }
    let sub:Vec<u16>="SOFTWARE\\ALEC\\Guardian".encode_utf16().chain(Some(0)).collect();
    let name:Vec<u16>="ClientConfig".encode_utf16().chain(Some(0)).collect();
    let mut handle:Hkey=ptr::null_mut();
    let root=(0x80000002u32 as i32 as isize) as Hkey;
    let result=unsafe{RegOpenKeyExW(root,sub.as_ptr(),0,0x0101,&mut handle)};
    if result==2||result==3{return Ok(None);}
    if result!=0{return Err(io::Error::from_raw_os_error(result));}
    let mut buffer=vec![0u16;32768];
    let mut size=(buffer.len()*2) as u32;
    let result=unsafe{RegGetValueW(handle,ptr::null(),name.as_ptr(),2,ptr::null_mut(),buffer.as_mut_ptr().cast(),&mut size)};
    unsafe{RegCloseKey(handle);}
    if result!=0{return Err(io::Error::from_raw_os_error(result));}
    if size<4||size%2!=0||size as usize>buffer.len()*2{return Err(io::Error::new(io::ErrorKind::InvalidData,"invalid Guardian policy size"));}
    let n=size as usize/2;
    if buffer[n-1]!=0||buffer[..n-1].contains(&0){return Err(io::Error::new(io::ErrorKind::InvalidData,"invalid Guardian policy string"));}
    let path=String::from_utf16(&buffer[..n-1]).map_err(|_|io::Error::new(io::ErrorKind::InvalidData,"invalid Guardian policy encoding"))?;
    if !Path::new(&path).is_absolute(){return Err(io::Error::new(io::ErrorKind::InvalidData,"invalid Guardian policy path"));}
    Ok(Some(path))
}


// Used by actual sidecar launch and a read-only installed binary probe.
#[cfg(windows)]
pub fn configure_guardian_command(cmd:&mut std::process::Command)->io::Result<bool>{
    cmd.env_remove("ALEC_GUARDIAN_CONFIG");
    cmd.env_remove("ALEC_GUARDIAN_REQUIRED");
    match guardian_policy()?{
        Some(path)=>{
            cmd.env("ALEC_GUARDIAN_CONFIG",path).env("ALEC_GUARDIAN_REQUIRED","1");
            Ok(true)
        },
        None=>Ok(false),
    }
}
#[cfg(windows)]
pub fn guardian_policy_probe()->i32{
    let mut cmd=std::process::Command::new("unused");
    match configure_guardian_command(&mut cmd){
        Err(_)=>12,
        Ok(required)=>{
            let config=cmd.get_envs().find(|(k,_)|*k=="ALEC_GUARDIAN_CONFIG").and_then(|(_,v)|v);
            let marker=cmd.get_envs().find(|(k,_)|*k=="ALEC_GUARDIAN_REQUIRED").and_then(|(_,v)|v);
            if required&&config.is_some()&&marker==Some(std::ffi::OsStr::new("1")){0}
            else if !required&&config.is_none()&&marker.is_none(){10}
            else{13}
        }
    }
}
