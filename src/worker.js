self.onmessage=async e=>{
 try{
  const file=e.data;
  requireData(file.size>15,'file');requireData(file.size<=LIMIT,'size');
  const bytes=new Uint8Array(await file.arrayBuffer());
  const output=inspect(bytes);
  self.postMessage({ok:true,report:output})
 }catch(err){
  const key=['size','file','schema','compressed','format','version','many'].includes(err.message)?err.message:'file';
  self.postMessage({ok:false,key})
 }
};

