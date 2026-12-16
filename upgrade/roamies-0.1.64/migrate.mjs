// Single isolated source integration command. No credentials, publication or install.
// Run in a disposable CI workspace; never against the installed ALEC profile.
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdirSync,existsSync,writeFileSync,readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildVioletGyroscope,verifyVioletGyroscope} from './violet-gyro.mjs';
import {reconcileKnown} from './reconcile.mjs';
import {reconcileReviewedHunks} from './reviewed-hunks.mjs';
import {reconcileStructure} from './structure.mjs';
import {reconcileCore} from './core.mjs';
import {reconcilePanel} from './panel.mjs';
import {applyUpgradeGuards} from './upgrade-guards.mjs';
import {applyRegressionRepairs} from './regression-repair.mjs';
import {repairRuntime} from './runtime-repair.mjs';
const repo=resolve(fileURLToPath(new URL('../..',import.meta.url)));
const base='362645466349f4c520ad453d94a94c2481776c2f',target='ce779ad68899a3ce0b17afbecf060a8f7885177e';
const [workspaceArg='roamies-upgrade-work',reportArg='roamies-upgrade-evidence']=process.argv.slice(2);
const workspace=resolve(workspaceArg),report=resolve(reportArg);
if(existsSync(workspace)||workspace===report||workspace===repo||report===repo)throw Error('disposable_workspace_required');
mkdirSync(report,{recursive:true});
const git=(...args)=>execFileSync('git',['-C',workspace,...args],{encoding:'utf8',maxBuffer:64*1024*1024});
const node=(...args)=>execFileSync(process.execPath,args.map((x,i)=>i===0?join(repo,x):x),{stdio:'inherit',cwd:repo,env:{...process.env,ALEC_UPDATER_PUBLIC_KEY:'',TAURI_SIGNING_PRIVATE_KEY:'',TAURI_SIGNING_PRIVATE_KEY_PASSWORD:''}});
const evidence={base,target,alecCommit:process.env.GITHUB_SHA??'local',status:'started',conflicts:[],preserved:[],upstreamChanged:[],warnings:[],installerAuthorized:false};
function save(){writeFileSync(join(report,'migration-report.json'),JSON.stringify(evidence,null,2)+'\n');}
try{
 execFileSync('git',['-c','core.autocrlf=false','clone','--branch','v0.1.51','--depth','1','https://github.com/KenKaiii/Roamies.git',workspace],{stdio:'inherit'});
 if(git('rev-parse','HEAD').trim()!==base)throw Error('base_pin_mismatch');
 git('config','core.autocrlf','false');git('config','user.name','ALEC compatibility audit');git('config','user.email','alec-ci@users.noreply.github.com');
 git('fetch','--depth=1','origin','refs/tags/v0.1.64:refs/tags/v0.1.64');
 if(git('rev-parse','v0.1.64^{commit}').trim()!==target)throw Error('target_pin_mismatch');
 const officialOrb=git('show',target+':showcase/roamies/jarvis.js');
 const violet=buildVioletGyroscope(officialOrb);
 evidence.orb=verifyVioletGyroscope(violet);
 writeFileSync(join(report,'alec-violet-gyroscope.js'),violet);
 // Generate ALL existing ALEC modifications with their unchanged original
 // parity/anchor checks before attempting the upstream migration.
 node('desktop-redesign/native/preparar-fonte.mjs',workspace,'--public');
 node('desktop-redesign/native/verificar-paridade.mjs',workspace);
 node('desktop-redesign/native/releases/0.8.5/apply-0.8.5.mjs',workspace);
 node('desktop-redesign/native/releases/1.0.0/apply-cognitive-core.mjs',workspace);
 node('desktop-redesign/native/releases/1.0.0/apply-mission-engine.mjs',workspace);
 node('desktop-redesign/native/releases/1.0.0/prepare-internal-100.mjs','prepare',workspace);
 git('add','-A');git('commit','-m','Temporary full ALEC 1.0 generated source');
 const alec=git('rev-parse','HEAD').trim();evidence.generatedAlec=alec;
 const added=git('diff','--name-only','--diff-filter=A',base,alec).trim().split('\n').filter(Boolean);
 const changed=git('diff','--name-status',base,target).trim().split('\n').filter(Boolean);evidence.upstreamChanged=changed;
 // Synthetic target tree with the OLD baseline as sole parent; exact official
 // tree verified independently. Handles shallow clones without history ambiguity.
 const targetTree=git('rev-parse',target+'^{tree}').trim();
 const synthetic=git('commit-tree',targetTree,'-p',base,'-m','Pinned official Roamies 0.1.64 tree').trim();
 if(git('rev-parse',synthetic+'^{tree}').trim()!==targetTree)throw Error('synthetic_tree_mismatch');
 const merge=spawnSync('git',['-C',workspace,'-c','merge.conflictStyle=diff3','merge','--no-commit','--no-ff',synthetic],{encoding:'utf8',maxBuffer:64*1024*1024});
 writeFileSync(join(report,'merge.log'),(merge.stdout??'')+'\n'+(merge.stderr??''));
 const initialConflicts=git('diff','--name-only','--diff-filter=U').trim().split('\n').filter(Boolean);
 evidence.initialConflicts=initialConflicts;evidence.resolved=[];
 for(const path of initialConflicts){
  const stages={base:git('show',':1:'+path),ours:git('show',':2:'+path),theirs:git('show',':3:'+path)};
  const conflictText=readFileSync(join(workspace,path),'utf8');
  const resolved=reconcileKnown(path,stages)??reconcileReviewedHunks(path,conflictText)??reconcileStructure(path,conflictText)??reconcilePanel(path,conflictText)??reconcileCore(path,conflictText);
  if(!resolved)continue;
  writeFileSync(join(workspace,path),resolved.text);git('add','--',path);
  evidence.resolved.push({path,rule:resolved.rule});
 }
 evidence.conflicts=git('diff','--name-only','--diff-filter=U').trim().split('\n').filter(Boolean);
 // Publish exact conflict hunks from this public, synthetic build only.
 // Never include credentials, installed profiles or arbitrary workspace data.
 const remaining=join(report,'remaining-conflicts');mkdirSync(remaining,{recursive:true});
 for(const path of evidence.conflicts){
  const name=path.replaceAll('/','__');
  const text=readFileSync(join(workspace,path),'utf8');
  writeFileSync(join(remaining,name+'.diff3.txt'),text);
 }
 console.log(JSON.stringify({initial:initialConflicts.length,resolved:evidence.resolved,remaining:evidence.conflicts,orb:evidence.orb},null,2));
 evidence.preserved=added.map(path=>({path,preserved:existsSync(join(workspace,path))&&!evidence.conflicts.includes(path),unchanged:!evidence.conflicts.includes(path)&&git('ls-files','-s','--',path).split('\t')[0].split(' ')[1]===git('rev-parse',alec+':'+path).trim()}));
 evidence.missingAlecFiles=evidence.preserved.filter(x=>!x.preserved||!x.unchanged).map(x=>x.path);
 // Never resolve a conflict with ours/theirs globally. Record paths and stages;
 // a qualified human/agent must reconcile each overlapping behavior.
 if((merge.status!==0&&initialConflicts.length===0)||evidence.conflicts.length||evidence.missingAlecFiles.length){
  evidence.status='manual_reconciliation_required';
  evidence.warnings.push('Do not build or install unresolved source. Preserve every ALEC feature.');
  const stages=git('ls-files','-u');writeFileSync(join(report,'conflict-stages.txt'),stages);
  save();process.exitCode=1;
 }else{
  evidence.authorizedSourceAdaptations=applyUpgradeGuards(workspace);
  evidence.runtimeRepairs=repairRuntime(workspace);
  evidence.regressionFixtureAdaptations=applyRegressionRepairs(workspace);
  const jarvis=join(workspace,'showcase/roamies/jarvis.js');
  const current=readFileSync(jarvis,'utf8');
  if(!current.includes('alecOrb'))throw Error('alec_orb_contract_missing');
  writeFileSync(jarvis,current+'\n'+violet);
  node('upgrade/roamies-0.1.64/verify-candidate.mjs',workspace);
  evidence.status='source_candidate_requires_full_regression_and_visual_review';
  evidence.warnings.push('Source merge and syntax gates are not installed-host acceptance. Do not distribute.');
  save();
 }
}catch(error){evidence.status='blocked';evidence.warnings.push(String(error?.message??error).slice(0,700));save();process.exitCode=1;}
