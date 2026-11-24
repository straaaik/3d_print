/* eslint-disable @typescript-eslint/no-require-imports -- Standalone CommonJS audit tool, not application code. */
const fs = require('node:fs');
const path = require('node:path');
const ts = require('../../../node_modules/typescript');
const root = path.resolve(__dirname, '../../..');
const walk = dir => fs.readdirSync(dir, {withFileTypes:true}).flatMap(entry => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);
const files = walk(path.join(root, 'src')).filter(f => /\.[cm]?[jt]sx?$/.test(f));
const known = new Set(files);
const resolveImport = (file, spec) => {
  if (!spec.startsWith('.') && !spec.startsWith('@/')) return null;
  const base = spec.startsWith('@/') ? path.join(root, 'src', spec.slice(2)) : path.resolve(path.dirname(file), spec);
  return [base, ...['.ts','.tsx','.js','.jsx','/index.ts','/index.tsx'].map(ext=>base+ext)].find(f=>known.has(f));
};
const graph = new Map(); const exportedSymbols = []; const packages = new Set();
const texts = new Map(files.map(f=>[f,fs.readFileSync(f,'utf8')]));
for (const file of files) {
  const sf=ts.createSourceFile(file,texts.get(file),ts.ScriptTarget.Latest,true);
  const edges=[];
  const visit = node => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      const spec=node.moduleSpecifier.text; const target=resolveImport(file,spec); if(target) edges.push(target);
      else if(!spec.startsWith('.')&&!spec.startsWith('@/')) packages.add(spec.split('/').slice(0,spec.startsWith('@')?2:1).join('/'));
    }
    if(ts.isCallExpression(node) && node.arguments[0] && ts.isStringLiteral(node.arguments[0]) && (node.expression.kind===ts.SyntaxKind.ImportKeyword || node.expression.getText(sf)==='require')) {
      const target=resolveImport(file,node.arguments[0].text); if(target) edges.push(target);
    }
    if(node.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword) && (ts.isFunctionDeclaration(node)||ts.isClassDeclaration(node)) && node.name) exportedSymbols.push({file,name:node.name.text,line:sf.getLineAndCharacterOfPosition(node.getStart()).line+1});
    ts.forEachChild(node,visit);
  };
  visit(sf); graph.set(file,edges);
}
const roots=files.filter(f=>/[/\\]app[/\\]/.test(f)&&/[/\\](page|layout|route|loading|error|global-error|not-found|template|default|sitemap|robots|manifest|icon|opengraph-image|twitter-image)\.[jt]sx?$/.test(f)||/[/\\]proxy\.ts$/.test(f));
const seen=new Set(); const traverse=f=>{if(seen.has(f))return;seen.add(f);(graph.get(f)||[]).forEach(traverse);}; roots.forEach(traverse);
const rel=f=>path.relative(root,f).replaceAll('\\','/');
const testFiles=walk(path.join(root,'tests')).filter(f=>/\.test\.tsx?$/.test(f));
const runner=fs.readFileSync(path.join(root,'scripts/test.mjs'),'utf8');
const packageJson=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
const candidates=exportedSymbols.filter(e=>![...texts].some(([f,text])=>f!==e.file&&new RegExp('\\b'+e.name+'\\b').test(text))).map(e=>({...e,file:rel(e.file)}));
const results={sourceFiles:files.length,sourceLines:[...texts.values()].reduce((sum,t)=>sum+t.split('\n').length,0),roots:roots.map(rel),unreachableFromRoutes:files.filter(f=>!seen.has(f)).map(rel),exportNamesNotMentionedInOtherSource:candidates,largestSource:files.map(f=>({file:rel(f),lines:texts.get(f).split('\n').length,bytes:fs.statSync(f).size})).sort((a,b)=>b.lines-a.lines).slice(0,15),testFiles:testFiles.length,testsMissingFromRunner:testFiles.filter(f=>!runner.includes(path.basename(f).replace(/\.tsx?$/,'.js'))).map(rel),dependenciesWithoutSourceImports:Object.keys(packageJson.dependencies).filter(p=>!packages.has(p)),largestPublicFiles:walk(path.join(root,'public')).map(f=>({file:rel(f),bytes:fs.statSync(f).size})).sort((a,b)=>b.bytes-a.bytes).slice(0,15)};
fs.writeFileSync(path.join(__dirname,'static-audit.json'),JSON.stringify(results,null,2));
console.log(JSON.stringify(results,null,2));
