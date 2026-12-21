import {GET as loadAccountsPayload} from '@/app/api/accounts/route';
import {validAccountRows,validAccountCapacity} from '@/lib/workspace-directory-contract';
import AccountsClient,{type Account,type Payload} from './AccountsClient';

const LOAD_TIMEOUT_MS=8000;

/**
 * Reads the directory with the same authenticated handler the client uses, so columns,
 * plan capacity and statement counts have one owner. Null (timeout, error, malformed data)
 * hands control to the client's verified retry path instead of showing a false empty list.
 */
async function loadInitialAccounts():Promise<Payload|null>{
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  const response=await Promise.race([
   loadAccountsPayload(new Request('http://internal.invalid/api/accounts?include=statement-health')),
   new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),LOAD_TIMEOUT_MS)})
  ]);
  if(!response||!response.ok)return null;
  const payload=await response.json() as Payload;
  if(!validAccountRows(payload.accounts))return null;
  const accounts:Account[]=payload.accounts!.map(a=>({id:a.id,name:a.name,institution:a.institution,account_type:a.account_type,currency:a.currency,last4:a.last4,active:a.active,statementCount:a.statementCount,statementHealth:a.statementHealth??null}));
  return {accounts,capacity:validAccountCapacity(payload.capacity)?payload.capacity:undefined};
 }catch{
  return null;
 }finally{
  if(timer)clearTimeout(timer);
 }
}

export default async function AccountsPage(){
 return <AccountsClient initial={await loadInitialAccounts()}/>;
}
