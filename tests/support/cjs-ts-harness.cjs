// Shared loader for the Node CJS tests: compiles .ts/.tsx on demand and resolves the same "@/" alias
// as tsconfig.json, so a component under test can import "@/lib/..." without a mock per import.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..','..');
const config=ts.readConfigFile(path.join(root,'tsconfig.json'),ts.sys.readFile).config.compilerOptions||{};
const aliases=Object.entries(config.paths||{}).map(([pattern,targets])=>({prefix:pattern.replace(/\*$/,''),target:String(targets[0]).replace(/\*$/,'')}));
const extensions=['.ts','.tsx','.js','.cjs','.mjs','.json'];
function resolveFile(base){
 const isFile=f=>{try{return fs.statSync(f).isFile()}catch{return false}};
 if(isFile(base))return base;
 for(const ext of extensions)if(isFile(base+ext))return base+ext;
 for(const ext of extensions)if(isFile(path.join(base,'index'+ext)))return path.join(base,'index'+ext);
 return null;
}
function aliasPath(name){
 for(const {prefix,target} of aliases)if(prefix&&name.startsWith(prefix))return path.resolve(root,config.baseUrl||'.',target,name.slice(prefix.length));
 return null;
}
const stylesheet=()=>new Proxy({},{get:(_,key)=>key==='default'?new Proxy({},{get:(__,cls)=>String(cls)}):String(key)});
/** Compile one TS/TSX file. `overrides` replace imports by their exact specifier, as before. */
function compile(file,overrides={},cache=new Map()){
 const filename=path.resolve(root,file);
 if(cache.has(filename))return cache.get(filename).exports;
 const m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(path.dirname(filename));
 cache.set(filename,m);
 const original=m.require.bind(m);
 m.require=name=>{
  if(Object.prototype.hasOwnProperty.call(overrides,name))return overrides[name];
  if(/\.css$/.test(name))return stylesheet();
  const mapped=aliasPath(name)??(name.startsWith('.')?path.resolve(path.dirname(filename),name):null);
  if(mapped){
   const resolved=resolveFile(mapped);
   if(!resolved)throw new Error('Cannot find module '+JSON.stringify(name)+' imported from '+path.relative(root,filename));
   return /\.(ts|tsx)$/.test(resolved)?compile(resolved,overrides,cache):original(resolved);
  }
  return original(name);
 };
 const source=ts.transpileModule(fs.readFileSync(filename,'utf8'),{fileName:filename,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 m._compile(source,filename);
 return m.exports;
}
module.exports={compile,resolveFile,aliasPath};
