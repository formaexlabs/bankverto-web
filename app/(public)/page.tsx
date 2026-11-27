import {headers} from 'next/headers';
import {anonymousPreviewConfig} from "@/lib/anonymous-preview";
import HomeExperience from "../components/HomeExperience";
import {createPublicCatalogClient} from "@/lib/supabase/public-catalog";
import {freePlanFromCatalog} from "@/lib/public-plan-copy";
import {homeMetadata,publicFinancialSoftwareSchema,safeJsonLd} from "@/lib/seo";

export const metadata=homeMetadata;

export default async function Home(){
 const requestHeaders=await headers();
 const nonce=requestHeaders.get('x-nonce')||undefined;
 const trial=anonymousPreviewConfig();
  let plans:unknown=null;
  try{
    const client=createPublicCatalogClient();
    const result=await client.from('billing_plans')
      .select('code,upload_limit,page_limit')
      .in('code',['personal_free','ca_free'])
      .eq('active',true);
    if(!result.error)plans=result.data;
  }catch{
    // The public site stays usable during a catalog outage. Avoid showing
    // a hard-coded allowance that could already have changed.
  }
  return <>
    <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(publicFinancialSoftwareSchema)}}/>
    <HomeExperience
      anonymousPreview={Boolean(trial&&requestHeaders.get("host")===trial.host)}
      personalFree={freePlanFromCatalog(plans,'personal_free')}
      caFree={freePlanFromCatalog(plans,'ca_free')}
    />
  </>;
}
