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
 halt();data=null;exampleOn=false;clearFolder();q('compare').hidden=true;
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
 skippedText=q('skipped').textContent;defaultTitle=q('now').textContent;defaultAdvice=q('advice').textContent;
 exampleOn=example;q('compare').hidden=!unique;setButtons();
 if(unique){if(example)compare(exampleFiles);else render()}
 q('report').focus({preventScroll:true});q('report').scrollIntoView({block:'start'})
}
function textNode(tag,text){const node=document.createElement(tag);node.textContent=text;return node}
let folder=null,exampleOn=false,skippedText='',defaultAdvice='',defaultTitle='';
const exampleFiles=[
 ['Cobalt','Color',504136],['Cobalt','Roughness',496281],['Cobalt','Relief',295278],
 ['Apricot','Color',465175],['Apricot','Roughness',480783],['Apricot','Relief',273818]
].map(([group,base,size])=>({name:base+'.png',webkitRelativePath:'Recovered/'+group+'/Export/'+base+'.png',size}));
function indexFolder(groups,files){
 if(files.length>45000)throw Error('limit');
 const key=s=>s.normalize('NFC').toLowerCase();
 const byName=new Map(groups.map(g=>[key(g.base),g]));
 const lists=new Map(groups.map(g=>[g,[]]));
 let chars=0,empty=0,ignored=0,matches=0;
 for(const f of files){
  const name=f.name,rel=f.webkitRelativePath;
  if(!rel||!rel.includes('/'))throw Error('support');
  chars+=rel.length;
  if(chars>4500000)throw Error('limit');
  if(rel.length>4096||/[\0-\x1f\x7f\u2028\u2029\u202a-\u202e\u2066-\u2069\\]/u.test(rel)||rel.slice(rel.lastIndexOf('/')+1)!==name||rel.split('/').some(v=>!v||v==='.'||v==='..')){
   ignored++;continue
  }
  const g=byName.get(key(name));
  if(!g)continue;
  const size=f.size;
  if(!Number.isSafeInteger(size)||size<=0){empty++;continue}
  lists.get(g).push({name,rel,size});matches++
 }
 const lookup=new Map(),totals={many:0,one:0,none:0,review:0};
 for(const [g,list] of lists){
  const count=list.length,mode=count>1?'many':count?'one':'none';
  list.sort((a,b)=>b.size-a.size||(a.rel<b.rel?-1:a.rel>b.rel?1:0));
  const spell=!g.exact||list.some(f=>f.name!==g.base);
  const tie=count>1&&list[0].size===list[1].size;
  const review=spell||count>1||g.paths.length>1;
  const likely=!!count&&!tie&&!spell&&!ignored;
  lookup.set(g,{list,count,mode,review,tie,spell,likely});
  totals[mode]++;if(review)totals.review++
 }
 return {lookup,totals,empty,ignored,matches,scanned:files.length}
}
function nameFlag(g){return g.paths.length>1||!!folder?.lookup.get(g)?.review}
function setButtons(){
 const canPick='webkitdirectory' in q('tree');
 q('browseTree').hidden=exampleOn||!canPick;
 q('browseTree').textContent=folder?'Change folder':'Choose folder';
 q('showTree').hidden=!exampleOn||!!folder;
 q('resetTree').textContent=exampleOn?'Hide sample matches':'Remove folder';
 q('resetTree').hidden=!folder;
 q('folderFacts').hidden=!folder;
 q('folderPrompt').textContent=exampleOn?'The sample has two sets of textures. Compare their six files without opening anything from your device.':canPick?'Optional. Choose the folder you’d search in Blender. Only file names, subfolders and sizes are compared, on this device.':'To compare folders, open this page in a desktop browser that supports folder selection.';
 q('folderStatus').textContent='';
 q('folderStatus').className='';
 q('resultKind').value='all'
}
function clearFolder(){
 folder=null;
 q('tree').value='';setButtons();
 if(data){
  q('skipped').textContent=skippedText;
  q('only').checked=!!data.risk;q('only').disabled=!data.risk;
  q('extension').hidden=!data.risk;q('now').textContent=defaultTitle;q('advice').textContent=defaultAdvice;
  q('filter').value='';render()
 }
}
function compare(files){
 if(!data||!files.length)return;
 let index;
 try{index=indexFolder(data.groups,files)}
 catch(e){
  clearFolder();q('folderStatus').className='warn';
  q('folderStatus').textContent=e.message==='support'?'This browser did not share subfolders. Try a desktop browser.':'Folder too large to compare. Try a smaller set, up to 45,000 files.';
  return
 }
 folder=index;setButtons();
 const {totals,scanned,matches,ignored,empty}=folder;
 q('only').checked=false;q('only').disabled=!totals.review;
 q('filter').value='';
 q('skipped').textContent=skippedText.replace('No disk search was performed.','');
 q('folderStatus').textContent=(exampleOn?'Two Mugs example':'Selected folder')+' · '+plural(scanned,'file')+' checked · '+plural(matches,'candidate')+' across '+plural(data.groups.length,'saved name')+'.';
 q('manyCount').textContent=totals.many;q('singleCount').textContent=totals.one;q('noneCount').textContent=totals.none;
 q('exceptions').hidden=!ignored&&!empty;
 q('exceptions').textContent=[ignored?plural(ignored,'path')+' skipped. The comparison may be incomplete.':'',empty?plural(empty,'empty or unreadable file')+' excluded.':''].filter(Boolean).join(' ');
 if(totals.review){
  q('extension').hidden=false;
  q('now').textContent=exampleOn?'One search could give both mugs the same color':'Review the folders before relinking';
  q('advice').textContent=exampleOn?'Cobalt has the larger Color.png. Using it for both materials would lose the apricot glaze. Keep each mug’s maps in its own set.':'Check each texture against its material. You can replace an image manually or preview the maps together in Blender.'
 }else{
  q('extension').hidden=true;
  q('now').textContent=totals.none?'Check the search folder':'One file per name in this folder';
  q('advice').textContent=totals.none?'Some saved names have no match in this folder. Check the original paths in Blender and try a different folder if needed.':'There are no competing names here. Verify the images on a copy of the scene before saving changes.'
 }
 render()
}
function badge(hit){
 if(!hit.count)return 'No match';
 if(hit.spell)return 'Check spelling';
 if(hit.tie)return 'Largest size tied';
 if(!hit.likely)return 'Incomplete list';
 return hit.count>1?'Largest by size':'One candidate'
}
function bytes(n){return n.toLocaleString('en-US')+' B'}
function drawMatches(container,g){
 const hit=folder.lookup.get(g),box=document.createElement('div');
 box.className='found';
 box.append(textNode('b','Folder · '+badge(hit)));
 if(hit.spell&&hit.count)box.append(textNode('small','Case or spelling differs. A match can depend on the platform.'));
 if(hit.tie)box.append(textNode('small','Several files share the largest size. Check them manually.'));
 let shown=0;
 const more=textNode('button','');
 more.type='button';more.className='plain';
 function chunk(count){
  const end=Math.min(hit.count,shown+count);
  for(;shown<end;shown++){
   const f=hit.list[shown],row=document.createElement('div');
   row.className='candidate'+(!shown&&hit.likely?' leadFile':'');
   const title=shown===0&&hit.likely&&hit.count>1?'Likely pick · ':'';
   row.append(textNode('code',shownPath(f.rel)),textNode('span',title+bytes(f.size)));
   box.append(row)
  }
  more.hidden=shown===hit.count;
  more.textContent='Show '+Math.min(20,hit.count-shown)+' more';
  if(!more.hidden)box.append(more)
 }
 if(hit.count){chunk(3);more.onclick=()=>{chunk(20);if(more.hidden){box.tabIndex=-1;box.focus({preventScroll:true})}}}
 if(!q('full').checked&&new Set(hit.list.map(c=>shownPath(c.rel))).size!==hit.count)box.append(textNode('small','Turn on Full paths to tell similar locations apart.'));
 container.append(box)
}
q('browseTree').onclick=()=>q('tree').click();
q('tree').onchange=e=>{try{compare(e.target.files)}finally{e.target.value=''}};
q('showTree').onclick=()=>{if(exampleOn)compare(exampleFiles)};
q('resetTree').onclick=()=>{clearFolder();q(exampleOn?'showTree':'browseTree').focus()};
q('resultKind').onchange=()=>{q('only').checked=false;render()};
q('explainPick').querySelector('a').onclick=()=>{q('selection').open=true};
function selected(){
 const needle=q('filter').value.trim().normalize('NFC').toLowerCase();
 const mode=q('resultKind').value;
 return data.groups.filter(g=>{
  if(q('only').checked&&!nameFlag(g))return false;
  if(folder&&mode!=='all'&&(mode==='review'?!nameFlag(g):folder.lookup.get(g).mode!==mode))return false;
  return g.base.normalize('NFC').toLowerCase().includes(needle)
 })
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
  const line=document.createElement('div');line.className=nameFlag(g)?'record flag':'record';
  const label=document.createElement('div');label.append(textNode('strong',g.base),textNode('small',kind(g)));
  const wrapper=document.createElement('div'),paths=document.createElement('div');wrapper.append(paths);
  const fill=()=>{paths.replaceChildren();for(const p of g.paths)paths.append(textNode('code',shownPath(p)))};
  if(g.paths.length>12){
   for(const p of g.paths.slice(0,4))paths.append(textNode('code',shownPath(p)));
   const btn=textNode('button','Show all '+g.paths.length+' paths');btn.className='plain';btn.type='button';btn.onclick=fill;paths.append(btn)
  }else fill();
  if(!q('full').checked && new Set(g.paths.map(shownPath)).size!==g.paths.length)paths.append(textNode('small','Short paths look the same. Turn on Full paths to compare.'));
  if(folder){wrapper.prepend(textNode('b','Saved in the scene'));drawMatches(wrapper,g)}
  line.append(label,wrapper);q('paths').append(line)
 }
 if(q('repairOffer'))q('repairOffer').hidden=!list.some(g=>nameFlag(g)&&(!folder||folder.lookup.get(g).count));
 q('counts').textContent=list.length?Math.min(limit,list.length)+' of '+plural(list.length,'filename'):'No names match this filter.';
 q('export').disabled=!list.length;
 q('more').hidden=limit>=list.length;q('exportNote').textContent=q('full').checked?'The export will include full paths. Review personal details before sharing.':'The list uses your current filter. Shortened paths can still include private names.'
}
function save(){
 if(!data)return;
 const lines=[(exampleOn?'Two Mugs example':'Texture Check')+' · Saved paths in Blender '+data.version,folder?'Filtered list. The comparison only uses folder names and file sizes. The original paths have not been verified.':'Only the filtered list is included. This is not a check of files on disk.',''];
 for(const g of selected()){
  lines.push(g.base+' · '+kind(g),...g.paths.map(p=>'  '+shownPath(p)));
  if(folder){
   const hit=folder.lookup.get(g);
   lines.push('  '+badge(hit));
   for(const f of hit.list)lines.push('    '+shownPath(f.rel)+' · '+bytes(f.size))
  }
  lines.push('')
 }
 const a=document.createElement('a');a.download='Texture-paths.txt';a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}));
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1200)
}
q('learn').onclick=()=>{q('manual').hidden=!q('manual').hidden;q('learn').setAttribute('aria-expanded',String(!q('manual').hidden))};
q('open').onclick=()=>q('pick').click();
q('pick').onchange=e=>{const files=Array.from(e.target.files);if(files.length)select(files)};
q('example').onclick=()=>show(sample,true);
q('clear').onclick=()=>{clear();q('open').focus()};
q('filter').oninput=()=>render();q('only').onchange=()=>{q('resultKind').value='all';render()};q('full').onchange=()=>render();
q('more').onclick=()=>{limit+=25;render(false)};q('export').onclick=save;
for(const name of ['dragenter','dragover','drop'])document.addEventListener(name,e=>{if(e.dataTransfer?.types.includes('Files'))e.preventDefault()});
q('drop').ondragover=e=>{e.preventDefault();q('drop').classList.add('drag')};
q('drop').ondragleave=()=>q('drop').classList.remove('drag');
q('drop').ondrop=e=>{e.preventDefault();q('drop').classList.remove('drag');select(Array.from(e.dataTransfer.files))};
window.addEventListener('pagehide',clear);
if(location.protocol==='file:')document.querySelector('.download').hidden=true;
})();
