import HomeExperience from "./components/HomeExperience";
import {createClient} from "@/lib/supabase/server";
import {freePlanFromCatalog} from "@/lib/public-plan-copy";

export default async function Home(){
  let plans:unknown=null;
  try{
    const client=await createClient();
    const result=await client.from('billing_plans')
      .select('code,upload_limit,page_limit')
      .in('code',['personal_free','ca_free'])
      .eq('active',true);
    if(!result.error)plans=result.data;
  }catch{
    // The public site stays usable during a catalog outage. Avoid showing
    // a hard-coded allowance that could already have changed.
  }
  return <HomeExperience
    personalFree={freePlanFromCatalog(plans,'personal_free')}
    caFree={freePlanFromCatalog(plans,'ca_free')}
  />;
}
