/** One calendar month, clamped to the last valid day (31 Jan → 28/29 Feb). */
export function supportDeadlines(createdAt:string){
 const created=new Date(createdAt);
 if(!Number.isFinite(created.getTime()))throw new Error('Invalid request time');
 const resolution=new Date(created),day=resolution.getUTCDate();
 resolution.setUTCDate(1);resolution.setUTCMonth(resolution.getUTCMonth()+1);
 const lastDay=new Date(Date.UTC(resolution.getUTCFullYear(),resolution.getUTCMonth()+1,0)).getUTCDate();
 resolution.setUTCDate(Math.min(day,lastDay));
 return {acknowledgementBy:new Date(created.getTime()+48*60*60*1000).toISOString(),resolutionBy:resolution.toISOString()};
}
