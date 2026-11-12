import {NextResponse} from 'next/server';

export function retiredFeatureResponse(){
 return NextResponse.json({error:'This feature is no longer available.',code:'feature_removed'},{status:410});
}
