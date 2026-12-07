// Reference from engineering output, not installed mutable configuration.
fn alec_pin_trust_reference(){
    use sha2::{Digest,Sha256};
    use std::{fs,io::Read,path::{Path,PathBuf}};
    fn hash(path:&Path)->String{
        println!("cargo:rerun-if-changed={}",path.display());
        let mut file=fs::File::open(path).expect("Missing ALEC trust component; run build.sh");
        let mut sha=Sha256::new();
        let mut bytes=[0u8;65536];
        let mut total=0u64;
        loop{
            let n=file.read(&mut bytes).expect("Read ALEC trust component");
            if n==0{break;}
            total+=n as u64;
            assert!(total<=256*1024*1024,"ALEC trust component too large");
            sha.update(&bytes[..n]);
        }
        assert!(total>0,"Empty ALEC trust component");
        format!("{:x}",sha.finalize())
    }
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref()!=Ok("windows"){return;}
    let root=PathBuf::from(std::env::var_os("CARGO_MANIFEST_DIR").unwrap());
    let target=std::env::var("TARGET").unwrap();
    let script=root.join("../sidecar/dist/sidekick.mjs");
    let node=root.join("binaries").join(format!("roamies-node-{target}.exe"));
    let node_hash=hash(&node);
    let script_hash=hash(&script);
    let sandbox=root.join("../sandbox-runtime");
    let helper_hash=hash(&sandbox.join("alec-sandbox-host.exe"));
    let worker_hash=hash(&sandbox.join("alec-transform-worker.mjs"));
    let transform_hash=hash(&sandbox.join("alec-transform-runtime.mjs"));
    let guardian=root.join("../guardian-runtime");
    let mut hashes=vec![format!("\"roamies-node.exe\":\"{node_hash}\"")];
    for name in ["alec-guardian-anchor.mjs","alec-guardian-transport.mjs","alec-guardian-server.mjs","alec-security-journal.mjs","guardian/AlecGuardianService.cs","guardian/Initialize-Guardian.mjs","guardian/Install-AlecGuardian.ps1","guardian/README.md"]{
        let digest=hash(&guardian.join(name));
        hashes.push(format!("\"{name}\":\"{digest}\""));
    }
    fs::write(guardian.join("guardian-manifest.json"),format!("{{{}}}\n",hashes.join(","))).expect("Write Guardian package manifest");
    let out=PathBuf::from(std::env::var_os("OUT_DIR").unwrap()).join("alec-trust-reference.rs");
    fs::write(out,format!("const ALEC_NODE_SHA256:&str={node_hash:?};\nconst ALEC_SIDEKICK_SHA256:&str={script_hash:?};\nconst ALEC_SANDBOX_HOST_SHA256:&str={helper_hash:?};\nconst ALEC_SANDBOX_WORKER_SHA256:&str={worker_hash:?};\nconst ALEC_SANDBOX_RUNTIME_SHA256:&str={transform_hash:?};\n")).expect("Write compiled ALEC trust reference");
}
