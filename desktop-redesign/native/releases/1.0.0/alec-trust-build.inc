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
    // The recovery payload contains the same engineering bytes as the
    // active package. Only the native compiled reference authorizes recovery.
    let voice=root.join("binaries").join(format!("roamies-voice-{target}.exe"));
    let hands=root.join("binaries").join(format!("roamies-hands-{target}.exe"));
    let voice_hash=hash(&voice);
    let hands_hash=hash(&hands);
    let sandbox_host=sandbox.join("alec-sandbox-host.exe");
    let sandbox_worker=sandbox.join("alec-transform-worker.mjs");
    let sandbox_runtime=sandbox.join("alec-transform-runtime.mjs");
    let recovery=root.join("../recovery-runtime");
    fs::create_dir_all(&recovery).expect("Create recovery payload");
    for (name,source,expected) in [
        ("node.bin",node.as_path(),node_hash.as_str()),
        ("sidekick.bin",script.as_path(),script_hash.as_str()),
        ("voice.bin",voice.as_path(),voice_hash.as_str()),
        ("hands.bin",hands.as_path(),hands_hash.as_str()),
        ("sandbox-host.bin",sandbox_host.as_path(),helper_hash.as_str()),
        ("sandbox-worker.bin",sandbox_worker.as_path(),worker_hash.as_str()),
        ("sandbox-runtime.bin",sandbox_runtime.as_path(),transform_hash.as_str()),
    ] {
        let destination=recovery.join(name);
        if !destination.is_file() || hash(&destination)!=expected {
            fs::copy(source,&destination).expect("Stage exact recovery bytes");
        }
        assert_eq!(hash(&destination),expected,"Recovery payload differs from compiled reference");
    }
    let guardian=root.join("../guardian-runtime");
    let mut hashes=vec![format!("\"roamies-node.exe\":\"{node_hash}\"")];
    for name in ["alec-guardian-anchor.mjs","alec-guardian-transport.mjs","alec-guardian-server.mjs","alec-security-journal.mjs","guardian/AlecGuardianService.cs","guardian/Initialize-Guardian.mjs","guardian/Install-AlecGuardian.ps1","guardian/README.md"]{
        let digest=hash(&guardian.join(name));
        hashes.push(format!("\"{name}\":\"{digest}\""));
    }
    fs::write(guardian.join("guardian-manifest.json"),format!("{{{}}}\n",hashes.join(","))).expect("Write Guardian package manifest");
    let out=PathBuf::from(std::env::var_os("OUT_DIR").unwrap()).join("alec-trust-reference.rs");
    fs::write(out,format!("const ALEC_NODE_SHA256:&str={node_hash:?};\nconst ALEC_SIDEKICK_SHA256:&str={script_hash:?};\nconst ALEC_SANDBOX_HOST_SHA256:&str={helper_hash:?};\nconst ALEC_SANDBOX_WORKER_SHA256:&str={worker_hash:?};\nconst ALEC_SANDBOX_RUNTIME_SHA256:&str={transform_hash:?};\nconst ALEC_VOICE_SHA256:&str={voice_hash:?};\nconst ALEC_HANDS_SHA256:&str={hands_hash:?};\n")).expect("Write compiled ALEC trust reference");
}
