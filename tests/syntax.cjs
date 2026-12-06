const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
let errors=0;
function scan(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())scan(f);else if(/\.tsx?$/.test(f)&&!f.endsWith('.d.ts'))check(f);}}
function check(f){const r=ts.transpileModule(fs.readFileSync(f,'utf8'),{fileName:f,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});for(const d of r.diagnostics||[]){errors++;console.error(f,ts.flattenDiagnosticMessageText(d.messageText,'\n'));}}
scan('src');check('vite.config.ts');console.log('Diagnostica sintattica:',errors);process.exitCode=errors?1:0;
