// Source identity only. This never interprets or validates transaction values.
export function localSourceMime(bytes:Uint8Array):string|null {
 if(bytes.length>=5&&[37,80,68,70,45].every((value,i)=>bytes[i]===value))return 'application/pdf';
 if(bytes.length>=8&&[137,80,78,71,13,10,26,10].every((value,i)=>bytes[i]===value))return 'image/png';
 if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
 return null;
}
export async function verifiedLocalSource(file:Blob,expected:string):Promise<Blob>{
 if(!/^[a-f0-9]{64}$/i.test(expected)||!file.size||file.size>25*1024*1024)throw new Error('Select the original PDF, PNG or JPEG (up to 25 MB).');
 const bytes=await file.arrayBuffer();
 const mime=localSourceMime(new Uint8Array(bytes));
 if(!mime)throw new Error('Only PDF, PNG and JPEG files can be previewed locally.');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),value=>value.toString(16).padStart(2,'0')).join('');
 if(hash!==expected.toLowerCase())throw new Error('This file does not match the original uploaded statement. Select the exact original file.');
 return new Blob([bytes],{type:mime});
}
