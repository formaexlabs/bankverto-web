import type {Metadata} from "next";

/** Canonical search domain; previews and alternate deployment aliases must
 * never publish themselves as competing canonical hosts. */
export const PUBLIC_SITE_ORIGIN="https://bankverto.com";
export const PUBLIC_OG_IMAGE=`${PUBLIC_SITE_ORIGIN}/opengraph-image`;
export const HOME_TITLE="Bankverto | AI Bank Statement Converter & Transaction Review";
const SOCIAL_ALT="Bankverto — financial records, made reviewable";

const canonicalBrand=(value:string)=>value.replace(/\bBankVerto\b/g,"Bankverto");

export function publicPageMetadata({
  path,title,description,
}:{
  path:`/${string}`;
  title:string;
  description:string;
}):Metadata{
  const canonical=PUBLIC_SITE_ORIGIN+path;
  return {
    title,
    description,
    alternates:{canonical},
    openGraph:{
      type:"website",
      locale:"en_IN",
      siteName:"Bankverto",
      url:canonical,
      title:canonicalBrand(title),
      description:canonicalBrand(description),
      images:[{url:PUBLIC_OG_IMAGE,width:1200,height:630,alt:SOCIAL_ALT}],
    },
    twitter:{
      card:"summary_large_image",
      title:canonicalBrand(title),
      description:canonicalBrand(description),
      images:[{url:PUBLIC_OG_IMAGE,alt:SOCIAL_ALT}],
    },
  };
}

const HOME_DESCRIPTION=
 "Convert PDF and scanned bank statements to Excel or CSV. Prepare TallyPrime XML in eligible CA plans, or track spending and budgets in Personal Finance.";

export const homeMetadata=publicPageMetadata({
 path:"/",title:HOME_TITLE,
 description:HOME_DESCRIPTION,
});

export const publicFinancialSoftwareSchema={
 "@context":"https://schema.org",
 "@graph":[
  {
   "@type":"Organization",
   "@id":`${PUBLIC_SITE_ORIGIN}/#organization`,
   name:"Bankverto",
   alternateName:["Bankverto.com"],
   url:`${PUBLIC_SITE_ORIGIN}/`,
   logo:{ "@type":"ImageObject",url:`${PUBLIC_SITE_ORIGIN}/icon-512.png`,width:512,height:512 },
   parentOrganization:{"@type":"Organization",name:"Formaexlabs"},
  },
  {
   "@type":"WebSite",
   "@id":`${PUBLIC_SITE_ORIGIN}/#website`,
   name:"Bankverto",
   url:`${PUBLIC_SITE_ORIGIN}/`,
   alternateName:["Bankverto.com"],
   publisher:{"@id":`${PUBLIC_SITE_ORIGIN}/#organization`},
   inLanguage:"en-IN",
   description:HOME_DESCRIPTION,
  },
  {
   "@type":"SoftwareApplication",
   "@id":`${PUBLIC_SITE_ORIGIN}/#application`,
   name:"Bankverto",
   url:`${PUBLIC_SITE_ORIGIN}/`,
   description:HOME_DESCRIPTION,
   applicationCategory:"FinanceApplication",
   operatingSystem:"Web browser",
   inLanguage:"en-IN",
   isAccessibleForFree:true,
   publisher:{"@id":`${PUBLIC_SITE_ORIGIN}/#organization`},
   offers:{"@type":"Offer",price:"0",priceCurrency:"INR",url:`${PUBLIC_SITE_ORIGIN}/pricing`},
   featureList:[
    "Bank statement processing",
    "Transaction review and correction",
    "Spending analytics and account-level insights",
    "Monthly budgets and subscriptions",
    "Editable budget templates based on statement spending",
    "Excel, CSV and plan-enabled JSON exports",
    "CA client workspaces and statement review",
    "CA practice reports and invoice matching",
    "Plan-enabled TallyPrime XML voucher preparation",
   ],
  },
  {
   "@type":"ItemList",
   "@id":`${PUBLIC_SITE_ORIGIN}/#sitenav`,
   name:"Primary Navigation",
   itemListElement:[
    ["Bank Statement to Excel","/features/pdf-bank-statement-converter"],
    ["Bank Statement to Tally XML","/features/bank-statement-to-tally-xml"],
    ["CA Workspace","/accountant-workspace"],
    ["Personal Finance","/personal-finance"],
    ["Pricing","/pricing"],
    ["Features","/features"],
   ].map(([name,path],index)=>({"@type":"SiteNavigationElement",position:index+1,name,url:PUBLIC_SITE_ORIGIN+path})),
  },
 ],
} as const;

/** Preserve valid JSON while ensuring a description cannot inject HTML tags. */
export function safeJsonLd(data:unknown):string{
 return JSON.stringify(data).replace(/</g,"\\u003c");
}
