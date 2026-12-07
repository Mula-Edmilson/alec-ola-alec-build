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
fn hash_regular(path:&Path)->io::Result<String>{
    use std::os::windows::fs::MetadataExt;
    let before=fs::symlink_metadata(path)?;
    if !before.is_file() || before.file_attributes() & 0x400 != 0 || before.len()==0 || before.len()>256*1024*1024{
        return Err(io::Error::new(io::ErrorKind::InvalidData,"untrusted runtime file"));
    }
    let mut file=fs::File::open(path)?;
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
    Ok(format!("{:x}",sha.finalize()))
}
#[cfg(windows)]
fn matches(path:&Path,expected:&str)->bool{
    hash_regular(path).map(|digest|digest==expected).unwrap_or(false)
}
#[cfg(windows)]
pub fn verify(node:&Path,script:&Path)->bool{
    matches(node,ALEC_NODE_SHA256)&&matches(script,ALEC_SIDEKICK_SHA256)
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
        fs::write(&p,b"abd").unwrap();
        assert!(!matches(&p,expected));
        fs::remove_file(&p).unwrap();
        assert!(!matches(&p,expected));
        fs::remove_dir(&dir).unwrap();
        assert_eq!(ALEC_NODE_SHA256.len(),64);
        assert_eq!(ALEC_SIDEKICK_SHA256.len(),64);
    }
}
