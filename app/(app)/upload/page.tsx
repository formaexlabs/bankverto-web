import Upload from './UploadClient';
export default async function UploadPage({searchParams}:{searchParams:Promise<{accountId?:string|string[]}>}){
 const {accountId}=await searchParams;
 return <Upload defaultAccountId={typeof accountId==='string'&&/^[0-9a-f-]{36}$/i.test(accountId)?accountId:undefined}/>;
}
