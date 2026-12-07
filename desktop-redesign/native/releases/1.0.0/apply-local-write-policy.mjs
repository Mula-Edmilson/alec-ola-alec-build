// The pinned 0.8.5 preparation can copy CRLF files on Windows.
// Normalize only line endings, then require every exact semantic anchor once.
// Never bypass an unexpected source layout or the native permission gate.
export function applyLocalWritePolicy(input){
  let source=input.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
  function replaceOnce(anchor,replacement){
    if(source.split(anchor).length!==2)throw Error('Unexpected ALEC local write policy integration point: '+anchor);
    source=source.replace(anchor,()=>replacement);
  }
  replaceOnce('export function createDesktopFileAccess({local}){','export function createDesktopFileAccess({local,enabled=()=>true}){');
  replaceOnce('  available(signal);\n  const file=write?destination(value):fs.realpathSync.native(value);','  available(signal);\n  if(write&&!enabled())throw Error("permission_revoked");\n  const file=write?destination(value):fs.realpathSync.native(value);');
  replaceOnce('   available(signal);\n   if(destination(value)!==file)throw Error(','   available(signal);\n   if(!enabled())throw Error("permission_revoked");\n   if(destination(value)!==file)throw Error(');
  return source;
}
