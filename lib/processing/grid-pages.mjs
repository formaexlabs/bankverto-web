// Chunking is a bounded transport operation, not transaction detection.
// Preserve all records in source order; context is explicitly non-owning.
export function gridPages(grid,maxPages=200){
 if(!grid||!['csv','xls','xlsx'].includes(grid.kind)||!Array.isArray(grid.records)||!grid.records.length)throw Error('invalid_native_statement');
 const budget=36000, groups=[];
 let current=[],size=0,offset=0;
 for(const record of grid.records){
   const bytes=Buffer.byteLength(JSON.stringify(record),'utf8')+8;
   if(bytes>budget)throw Error('statement_grid_record_too_large');
   if(current.length&&(current.length>=60||size+bytes>budget)){
     groups.push({start:offset,records:current});offset+=current.length;current=[];size=0;
   }
   current.push(record);size+=bytes;
 }
 if(current.length)groups.push({start:offset,records:current});
 if(groups.length>maxPages)throw Error('statement_page_limit');
 const context=(rows)=>{const out=[];let size=0;for(const row of rows){const bytes=Buffer.byteLength(JSON.stringify(row),'utf8')+8;if(size+bytes>6000)break;out.push(row);size+=bytes;}return out;};
 return groups.map((g,i)=>({pageNumber:i+1,pageCount:groups.length,grid:{
  kind:grid.kind,startRecord:g.start+1,records:g.records,
  firstRecords:i===0?[]:context(grid.records.slice(0,8)),
  previousRecords:i===0?[]:context(grid.records.slice(Math.max(0,g.start-3),g.start)),
  nextRecords:context(grid.records.slice(g.start+g.records.length,g.start+g.records.length+3)),
 }}));
}
