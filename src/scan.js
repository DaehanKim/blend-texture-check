/* Texture path inspection. Only metadata records are interpreted; never run embedded code. */
'use strict';
const MiB=1048576, LIMIT=192*MiB, readable=new TextDecoder('utf-8',{fatal:true});
const fail=key=>{throw new Error(key)};
const requireData=(ok,key='file')=>{if(!ok)fail(key)};
const viewOf=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const u32=(view,k)=>view.getUint32(k,true);
const u64=(view,k)=>{requireData(u32(view,k+4)===0,'size');return u32(view,k)};
const tag=(b,k)=>String.fromCharCode(b[k],b[k+1],b[k+2],b[k+3]);
// Blender writes Zstandard frames and an optional seek table. Check allocations before decoding.
function unpack(b){
 requireData(b.length>15 && b.length<=LIMIT,'size');
 if(tag(b,0)==='BLEN')return b;
 const v=viewOf(b);
 requireData(u32(v,0)===0xfd2fb528,'format');
 requireData(b.length<=96*MiB,'size');
 let i=0,total=0,steps=0;
 const frames=[];
 while(i<b.length){
  requireData(++steps<=8192,'size');
  const begin=i,magic=u32(v,i);i+=4;
  if(magic>=0x184d2a50 && magic<=0x184d2a5f){i+=4+u32(v,i);continue}
  requireData(magic===0xfd2fb528);
  const flags=v.getUint8(i++),single=!!(flags&32),check=!!(flags&4);
  requireData((flags&27)===0,'compressed');
  if(!single){
   const w=v.getUint8(i++), base=2**(10+(w>>3));
   requireData(base*(1+(w&7)/8)<=16*MiB,'size')
  }
  const bytes=[single?1:0,2,4,8][flags>>6];
  requireData(bytes>0,'compressed');
  const n=bytes===1?v.getUint8(i):bytes===2?v.getUint16(i,true)+256:bytes===4?u32(v,i):u64(v,i);
  i+=bytes;total+=n;
  requireData(n>0 && n<=16*MiB && total<=LIMIT,'size');
  let more=true,blocks=0;
  while(more){
   requireData(++blocks<=1024,'size');
   const h=v.getUint16(i,true)+(v.getUint8(i+2)<<16);i+=3;
   const kind=(h>>1)&3,len=h>>>3;
   requireData(kind!==3 && len<=131072);
   i+=(kind===1?1:len);more=!(h&1)
  }
  i+=check?4:0;
  requireData(i<=b.length);
  frames.push([begin,i,n])
 }
 requireData(i===b.length && total>=42);
 const raw=new Uint8Array(total);let offset=0;
 for(const [a,end,n] of frames){
  const decoded=fzstd.decompress(b.subarray(a,end));
  requireData(decoded.length===n,'compressed');raw.set(decoded,offset);offset+=n
 }
 return raw
}
function blocks(b){
 const v=viewOf(b),header=String.fromCharCode(...b.subarray(0,17));
 const modern=/^BLENDER17-01v05(0[0-3])$/.test(header);
 requireData(modern||header.startsWith('BLENDER-v405'),'version');
 const version=modern?'5.'+Number(header.slice(15)):'4.5';
 const len=modern?32:24;
 let i=modern?17:12,done=false,DNA=null,records=[],steps=0,linked=0;
 while(i+len<=b.length){
  requireData(++steps<2000000,'size');
  const code=tag(b,i),size=modern?u64(v,i+16):u32(v,i+4),start=i+len,end=start+size;
  requireData(end<=b.length);
  if(code==='ENDB'){requireData(size===0 && end===b.length);done=true;break}
  if(code==='DNA1'){requireData(!DNA && size<=4*MiB);DNA=b.subarray(start,end)}
  if(code==='IM\0\0'){
   requireData(records.length<9000,'many');
   requireData((modern?u64(v,i+24):u32(v,i+20))===1);
   records.push([start,size,u32(v,i+(modern?4:16))])
  }
  if(code==='ID\0\0')linked++;
  i=end
 }
 requireData(done && DNA);
 return {version,DNA,records,linked}
}
// Read Image and ID field locations from the file's SDNA schema. No hardcoded struct offsets.
function schema(b){
 const v=viewOf(b);let pos=0;
 function check(s){requireData(tag(b,pos)===s,'schema');pos+=4}
 function word(){pos+=2;return v.getUint16(pos-2,true)}
 function count(){pos+=4;const n=u32(v,pos-4);requireData(n>0 && n<=65536,'schema');return n}
 function align(){pos=(pos+3)&~3}
 function strings(code){
  check(code);const list=[],n=count();
  for(let k=0;k<n;k++){
   let end=b.indexOf(0,pos);
   requireData(end>=pos && end-pos<=512,'schema');
   list.push(readable.decode(b.subarray(pos,end)));
   pos=end+1
  }
  align();return list
 }
 check('SDNA');
 const names=strings('NAME'),types=strings('TYPE');check('TLEN');
 const sizes=types.map(()=>word());align();check('STRC');
 const total=count(),registry=new Map();
 for(let index=0;index<total;index++){
  const t=word(),name=types[t],fields=word();
  requireData(fields<=2048 && pos+4*fields<=b.length,'schema');
  if(!['Image','ID'].includes(name)){pos+=fields*4;continue}
  requireData(!registry.has(name),'schema');
  let cursor=0;const spec=new Map();
  for(let j=0;j<fields;j++){
   const tt=word(),raw=names[word()];
   requireData(types[tt] && raw,'schema');
   const field=raw.replace(/^\*+/,'').split('[')[0];
   let span=raw.includes('*')?8:sizes[tt];
   for(const hit of raw.matchAll(/\[(\d+)\]/g))span*=Number(hit[1]);
   requireData(span>0 && cursor+span<=sizes[t] && !spec.has(field),'schema');
   spec.set(field,{at:cursor,len:span,kind:types[tt],pointer:raw.includes('*')});
   cursor+=span
  }
  requireData(cursor===sizes[t],'schema');
  registry.set(name,{size:cursor,spec,index})
 }
 const layout=(key,s,len,ptr=false)=>{
  const f=registry.get(key)?.spec.get(s);
  requireData(f && f.len===len && f.pointer===ptr,'schema');
  return f.at
 };
 const im=registry.get('Image'),id=registry.get('ID');
 requireData(im && id && layout('Image','id',id.size)===0,'schema');
 return {bytes:im.size,index:im.index,path:layout('Image','name',1024),
         lib:layout('ID','lib',8,true),mode:layout('Image','source',2),
         single:layout('Image','packedfile',8,true),list:layout('Image','packedfiles',16)}
}

function inspect(input){
 const raw=unpack(input),v=viewOf(raw);
 const {version,DNA,records,linked}=blocks(raw),map=schema(DNA);
 const imageMap=new Map(),skip={internal:0,packed:0,library:0,unreadable:0};
 let counted=0;
 const set=i=>u32(v,i)!==0||u32(v,i+4)!==0;
 for(const [offset,len,index] of records){
  requireData(index===map.index && len===map.bytes,'schema');
  if(set(offset+map.lib)){skip.library++;continue}
  if(v.getInt16(offset+map.mode,true)!==1){skip.internal++;continue}
  if(set(offset+map.single)||set(offset+map.list)){skip.packed++;continue}
  const text=raw.subarray(offset+map.path,offset+map.path+1024);
  const end=text.indexOf(0);
  let name='';
  if(end>0)try{name=readable.decode(text.subarray(0,end))}catch{}
  // Treat the path as data only. Keep the original case so related names remain reviewable.
  if(!name||/[\0-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(name)){skip.unreadable++;continue}
  const path=name.replaceAll('\\','/'),base=path.slice(path.lastIndexOf('/')+1);
  if(!base || base==='.'||base==='..'){skip.unreadable++;continue}
  const key=base.normalize('NFC').toLowerCase();
  if(!imageMap.has(key))imageMap.set(key,new Map());
  const paths=imageMap.get(key);paths.set(path,(paths.get(path)||0)+1);counted++
 }
 const groups=Array.from(imageMap,([base,items])=>{
  const paths=[...items.keys()].sort(),uses=Array.from(items.values()).reduce((a,b)=>a+b,0);
  const exact=new Set(paths.map(p=>p.split('/').pop())).size===1;
  return {base:paths[0].split('/').pop(),paths,uses,exact}
 }).sort((a,b)=>b.paths.length-a.paths.length||a.base.localeCompare(b.base,'en'));
 const risk=groups.filter(g=>g.paths.length>1).length;
 return {version,skip,linked:!!linked,total:records.length,counted,unique:groups.reduce((a,g)=>a+g.paths.length,0),risk,groups}
}

