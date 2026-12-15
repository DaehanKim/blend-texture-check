(()=>{
'use strict';
const sample=@@EXAMPLE@@,worker=@@WORKER@@;
const q=id=>document.getElementById(id);
const errors={
 version:'This Blender version is outside the tested file formats. Try a copy saved in Blender 4.5 or 5.0–5.3.',
 format:'Choose a .blend file, extracted from any ZIP. Use a standard or uncompressed copy.',
 schema:'This file uses a different image layout. Try a standard copy saved in a supported Blender version.',
 size:'This file is larger than a reading limit. Try a smaller project or an uncompressed copy up to 192 MiB.',
 many:'This file has more than 9,000 local image records. Try a smaller project.',
 file:'Couldn’t read this file completely. Try a fresh copy from Blender.',
 compressed:'This compressed file layout is unsupported. In Blender, save an uncompressed copy and try that copy here.',
 multiple:'Choose one .blend file at a time.',
 timeout:'Reading took too long, so the check stopped. Try a smaller file.',
 worker:'Local reading is unavailable in this browser. Try a current desktop browser or the offline ZIP.'
};
let data=null,job=null,timer=null,limit=25;
function halt(){
 if(job){job.terminate();job=null}
 clearTimeout(timer);
 q('state').textContent='';q('state').className='';
 q('drop').setAttribute('aria-busy','false')
}
function clear(){
 halt();data=null;
 q('pick').value='';q('filter').value='';q('full').checked=false;q('only').checked=false;
 q('paths').replaceChildren();q('report').hidden=true;q('manual').hidden=true;
 q('learn').setAttribute('aria-expanded','false')
}
function message(key){
 halt();q('state').textContent=errors[key]||errors.file
}
function select(files){
 clear();
 if(files.length!==1)return message('multiple');
 const file=files[0];
 if(!/\.blend$/i.test(file.name))return message('format');
 if(file.size>192*1048576)return message('size');
 q('state').textContent='Reading image paths on this device…';q('state').className='busy';
 q('drop').setAttribute('aria-busy','true');
 let url='';
 try{
  url=URL.createObjectURL(new Blob([worker],{type:'text/javascript'}));
  job=new Worker(url);
  const started=job;
  job.onmessage=e=>{if(job!==started)return;halt();if(e.data.ok)show(e.data.report,false);else message(e.data.key)};
  job.onerror=e=>{e.preventDefault();if(job===started)message('worker')};
  job.onmessageerror=()=>{if(job===started)message('file')};
  timer=setTimeout(()=>{if(job===started)message('timeout')},12000);
  job.postMessage(file)
 }catch{message('worker')}
 finally{if(url)URL.revokeObjectURL(url)}
}
const plural=(n,s,m=s+'s')=>n+' '+(n===1?s:m);
function show(report,example){
 clear();data=report;const {version,risk,counted,unique,total,skip,linked}=report;
 q('tagline').textContent=(example?'Sample · Two Mugs':'Local report')+' · Blender '+version;
 q('heading').textContent=risk===0?(unique?'No repeated names across paths':'No external stills to compare'):risk===1?'1 filename worth checking':risk+' filenames worth checking';
 q('stat').textContent=plural(unique,'saved path')+' from '+plural(counted,'external image record')+'.';
 let extras=[];
 const omitted=total-counted;
 if(omitted)extras.push(plural(omitted,'local record')+' skipped ('+[[skip.packed,'packed'],[skip.internal,'other sources'],[skip.library,'linked'],[skip.unreadable,'unreadable paths']].filter(v=>v[0]).map(v=>v.join(' ')).join(', ')+').');
 if(linked)extras.push('Library references detected. External libraries were not opened.');
 extras.push('No disk search was performed.');
 q('skipped').textContent=extras.join(' ');
 q('now').textContent=risk?'Check the folders before relinking':unique?'Try Blender’s built-in search first':'Check the source type';
 q('advice').textContent=risk?'Different saved paths can point to different textures or to the same file. Make a backup, check the material and compare each folder before changing any paths.':unique?'If images are missing, use File → External Data → Find Missing Files on a copy. Check the results before saving. We found no name conflicts in the paths we could read.':'This check covers external still images stored locally in the project. Open the file in Blender to review other image types.';
 q('extension').hidden=!risk;q('learn').hidden=!unique;
 q('report').hidden=false;
 q('browser').hidden=!unique;
 q('only').checked=!!risk;q('only').disabled=!risk;
 if(unique)render();
 q('report').focus({preventScroll:true});q('report').scrollIntoView({block:'start'})
}
function textNode(tag,text){const node=document.createElement(tag);node.textContent=text;return node}
function selected(){
 const needle=q('filter').value.trim().normalize('NFC').toLowerCase();
 return data.groups.filter(g=>(!q('only').checked||g.paths.length>1)&&g.base.normalize('NFC').toLowerCase().includes(needle))
}
function shownPath(path){
 if(q('full').checked)return path;
 const parts=path.split('/').filter(Boolean);
 if(parts.length<2)return '…/'+(parts[0]||'');
 return '…/'+parts.slice(-3).join('/')
}
function kind(g){
 if(g.paths.length===1)return g.uses>1?g.uses+' records · one path':'One path';
 return g.paths.length+' paths'+(g.exact?'':' · name variants')
}
function render(reset=true){
 if(!data)return;
 if(reset)limit=25;
 const list=selected();
 q('paths').replaceChildren();
 for(const g of list.slice(0,limit)){
  const line=document.createElement('div');line.className=g.paths.length>1?'record flag':'record';
  const label=document.createElement('div');label.append(textNode('strong',g.base),textNode('small',kind(g)));
  const paths=document.createElement('div');
  const fill=()=>{paths.replaceChildren();for(const p of g.paths)paths.append(textNode('code',shownPath(p)))};
  if(g.paths.length>12){
   for(const p of g.paths.slice(0,4))paths.append(textNode('code',shownPath(p)));
   const btn=textNode('button','Show all '+g.paths.length+' paths');btn.className='plain';btn.type='button';btn.onclick=fill;paths.append(btn)
  }else fill();
  if(!q('full').checked && new Set(g.paths.map(shownPath)).size!==g.paths.length)paths.append(textNode('small','Short paths look the same. Turn on Full paths to compare.'));
  line.append(label,paths);q('paths').append(line)
 }
 q('counts').textContent=list.length?Math.min(limit,list.length)+' of '+plural(list.length,'filename'):'No names match this filter.';
 q('export').disabled=!list.length;
 q('more').hidden=limit>=list.length;q('exportNote').textContent=q('full').checked?'The export will include full paths. Review personal details before sharing.':'The list uses your current filter. Shortened paths can still include private names.'
}
function save(){
 if(!data)return;
 const lines=['Texture Set Repair · Saved paths in Blender '+data.version,'Only the filtered list is included. This is not a check of files on disk.',''];
 for(const g of selected()){
  lines.push(g.base+' · '+kind(g),...g.paths.map(p=>'  '+shownPath(p)),'')
 }
 const a=document.createElement('a');a.download='Texture-paths.txt';a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}));
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1200)
}
q('learn').onclick=()=>{q('manual').hidden=!q('manual').hidden;q('learn').setAttribute('aria-expanded',String(!q('manual').hidden))};
q('open').onclick=()=>q('pick').click();
q('pick').onchange=e=>{const files=Array.from(e.target.files);if(files.length)select(files)};
q('example').onclick=()=>show(sample,true);
q('clear').onclick=()=>{clear();q('open').focus()};
q('filter').oninput=()=>render();q('only').onchange=()=>render();q('full').onchange=()=>render();
q('more').onclick=()=>{limit+=25;render(false)};q('export').onclick=save;
for(const name of ['dragenter','dragover','drop'])document.addEventListener(name,e=>{if(e.dataTransfer?.types.includes('Files'))e.preventDefault()});
q('drop').ondragover=e=>{e.preventDefault();q('drop').classList.add('drag')};
q('drop').ondragleave=()=>q('drop').classList.remove('drag');
q('drop').ondrop=e=>{e.preventDefault();q('drop').classList.remove('drag');select(Array.from(e.dataTransfer.files))};
window.addEventListener('pagehide',clear);
if(location.protocol==='file:')document.querySelector('.download').hidden=true;
})();
