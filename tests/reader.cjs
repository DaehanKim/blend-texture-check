/* node tests/reader.cjs [path/to/Two Mugs.blend] */
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const assert=require('node:assert/strict');
const src=path.resolve(__dirname,'..','src');
const library={fzstd:require(path.join(src,'fzstd.js')),TextDecoder};
vm.createContext(library,{codeGeneration:{strings:false,wasm:false}});
vm.runInContext(fs.readFileSync(path.join(src,'scan.js'),'utf8'),library);
const read=file=>JSON.parse(JSON.stringify(library.inspect(new Uint8Array(fs.readFileSync(file)))));
const expected=JSON.parse(fs.readFileSync(path.join(src,'sample.json')));
assert.deepEqual([expected.counted,expected.unique,expected.risk],[6,6,3]);
for(const group of expected.groups){
 assert.equal(group.paths.length,2);
 assert(group.paths[0].includes('Apricot/Export/'));
 assert(group.paths[1].includes('Cobalt/Export/'))
}
assert.throws(()=>library.inspect(new Uint8Array(0)));
assert.throws(()=>library.inspect(Buffer.from('Not a valid Blender file')));
const html=fs.readFileSync(path.join(src,'..','index.html'),'utf8');
assert(html.includes("connect-src 'none'")&&!html.includes('@@APP@@'));
const script=html.split('<script>')[1].split('</script>')[0];
const sum=require('node:crypto').createHash('sha256').update(script).digest('base64');
assert(html.includes("'sha256-"+sum+"'"));
if(process.argv[2]){
 assert.deepEqual(read(process.argv[2]),expected);
 console.log('Six textures and three duplicate filenames verified against Two Mugs.')
}
console.log('Sample, content policy, build and rejection checks passed.');

