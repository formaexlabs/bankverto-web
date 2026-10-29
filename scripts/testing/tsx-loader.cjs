// Compile the real component for the local-only synthetic Chromium fixture.
const ts=require('typescript'),path=require('node:path'),{execFileSync}=require('node:child_process');
module.exports=function(source){
 const {baseline,root}=this.getOptions();
 const relative=path.relative(root,this.resourcePath).split(path.sep).join('/');
 if(baseline&&/^(app|lib)\//.test(relative))source=execFileSync('git',['show',baseline+':'+relative],{cwd:root,encoding:'utf8'});
 return ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
};
