// Render the real navigation against route and membership fixtures. No network or writes.
const assert=require('node:assert/strict');
const fs=require('node:fs'),Module=require('node:module'),ts=require('typescript');
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const workspace='11111111-1111-4111-8111-111111111111';
const client='22222222-2222-4222-8222-222222222222';
let pathname='/ca',states=[];
const icon=()=>null;
const file='app/components/AppNav.tsx',m=new Module(file,module);
m.filename=file;m.paths=module.paths;
const original=m.require.bind(m);
m.require=name=>{
 if(name==='react')return {...React,useContext:()=>false,useEffect:()=>{},useRef:()=>({current:null}),useSyncExternalStore:()=>'',useState:initial=>[states.length?states.shift():initial,()=>{}]};
 if(name==='./WorkspaceNavLink')return {default:'a'};
 if(name==='./Brand'||name==='./ActionIcon'||name==='./WorkspaceCommand')return {default:icon};
 if(name==='next/navigation')return {useRouter:()=>({replace:()=>{}}),usePathname:()=>pathname,useSearchParams:()=>new URLSearchParams({workspaceId:workspace})};
 if(name==='./icons/iconRegistry')return {iconForRoute:()=>icon,productIcons:new Proxy({},{get:()=>icon})};
 if(name==='lucide-react')return new Proxy({},{get:()=>icon});
 if(name==='./NavigationContext')return {NavigationContext:{}};
 if(name==='@/lib/supabase/browser')return {createClient:()=>{throw Error('No network expected')}};
 if(name==='@/lib/workspace-routes')return {settingsHref:(family,id)=>family==='ca'?'/ca/settings?workspaceId='+id:'/settings'};
 if(name==='@/lib/ca-navigation')return {caNavigationMembership:()=>undefined};
 if(name==='@/lib/ca-workspace-request')return {workspaceCookieValue:()=>workspace};
 return original(name);
};
m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);
function render(route,{ca=true,resolved=true,restricted=false,clientId=''}={}){
 pathname=route;
 states=['',[],false,'loading','','',{key:JSON.stringify([ca,workspace,route==='/ca/portal']),name:'Test practice',client:restricted,clientId,resolved},false,{workspace:'',clients:[]}];
 return renderToStaticMarkup(React.createElement(m.exports.default,ca?{caWorkspaceId:workspace}:{}));
}
function upload(html){return html.match(/<a[^>]*class="[^"]*app-upload[^"]*"[^>]*>/)?.[0]||'';}
for(const route of ['/ca','/ca/clients','/ca/documents','/ca/review','/ca/reconciliation','/ca/invoices','/ca/rules','/ca/ledger','/ca/reports','/ca/audit','/ca/settings','/ca/billing','/ca/support','/ca/upload']){
 const html=render(route);
 assert(upload(html).includes('href="/ca/upload?workspaceId='+workspace+'"'),'manager Upload remains visible and scoped on '+route);
 assert.equal((html.match(/class="btn primary app-upload"/g)||[]).length,1,'one sidebar upload entry on '+route);
}
for(const route of ['/ca/portal','/ca/documents','/ca/upload']){
 const entry=upload(render(route,{restricted:true,clientId:client}));
 assert(entry.includes('clientId='+client)&&entry.includes('workspaceId='+workspace),'client upload keeps both scopes');
}
assert(!upload(render('/ca',{resolved:false})),'do not offer a guessed workspace upload before membership resolves');
assert(!upload(render('/ca/portal',{restricted:true})),'client without an assigned client must not get manager upload');
assert(upload(render('/dashboard',{ca:false})),'personal dashboard has the sidebar upload action');
assert(!upload(render('/upload',{ca:false})),'personal uploader does not duplicate its upload entry');
assert(upload(render('/transactions',{ca:false})).includes('href="/upload"'),'personal navigation destination stays personal');
const active=render('/ca/upload');
assert.match(active,/<a class="active" aria-current="location" href="\/ca\/documents\?workspaceId=/,'upload highlights its parent Statements section');
assert.match(render('/ca/documents'),/<a class="active" aria-current="page" href="\/ca\/documents\?workspaceId=/,'exact statement route is the current page');
assert.match(render('/ca/documents/fixture'),/<a class="active" aria-current="location" href="\/ca\/documents\?workspaceId=/,'document detail highlights parent section');
assert.match(render('/reports',{ca:false}),/<a class="active" aria-current="location" href="\/analytics"/,'financial reports highlight the consolidated analytics hub');
console.log('PASS upload availability across 14 CA routes, client/workspace scope, unresolved membership, active Statements and Personal behavior');
