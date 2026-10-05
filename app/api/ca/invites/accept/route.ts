import {NextResponse} from 'next/server';
function removed(){return NextResponse.json({error:'This feature is no longer available.',code:'feature_removed'},{status:410})}
export const POST=removed;
