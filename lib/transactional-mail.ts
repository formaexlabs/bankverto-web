import 'server-only';
import {after} from 'next/server';
import {drainTransactionalOutbox} from '@/lib/email/transactional-outbox';

/** Outbox is authoritative. Provider failure must never fail auth or billing. */
export function scheduleTransactionalMail(userId?:string){
 after(async()=>{
  try{await drainTransactionalOutbox(userId)}catch{/* The outbox can be retried. */}
 });
}
