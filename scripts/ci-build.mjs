import {spawnSync} from 'node:child_process';
import {PRODUCTION_SUPABASE_URL} from '../config/production.mjs';
const child=spawnSync(process.execPath,['node_modules/next/dist/bin/next','build'],{
 stdio:'inherit',env:{...process.env,NEXT_PUBLIC_SUPABASE_URL:PRODUCTION_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'ci-placeholder'},
});
process.exit(child.status??1);
