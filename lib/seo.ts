import type {Metadata} from "next";

/** Canonical search domain; previews and alternate deployment aliases must
 * never publish themselves as competing canonical hosts. */
export const PUBLIC_SITE_ORIGIN="https://bankverto.com";
export const PUBLIC_OG_IMAGE=`${PUBLIC_SITE_ORIGIN}/opengraph-image`;
export const HOME_TITLE="Bank Statement Converter, Personal Finance & CA Tools | Bankverto";
const SOCIAL_ALT="Bankverto — financial records, made reviewable";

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
      title,
      description,
      images:[{url:PUBLIC_OG_IMAGE,width:1200,height:630,alt:SOCIAL_ALT}],
    },
    twitter:{
      card:"summary_large_image",
      title,
      description,
      images:[{url:PUBLIC_OG_IMAGE,alt:SOCIAL_ALT}],
    },
  };
}

const HOME_DESCRIPTION=
 "Convert PDF and image bank statements to Excel or CSV with Bankverto. Track budgets and subscriptions, explore spending with AI, and review client statements in the CA Workspace.";

export const homeMetadata=publicPageMetadata({
 path:"/",title:HOME_TITLE,
 description:HOME_DESCRIPTION,
});

export const publicFinancialSoftwareSchema={
 "@context":"https://schema.org",
 "@graph":[
  {
   "@type":"WebSite",
   "@id":`${PUBLIC_SITE_ORIGIN}/#website`,
   name:"Bankverto",
   url:PUBLIC_SITE_ORIGIN,
   inLanguage:"en-IN",
   description:HOME_DESCRIPTION,
  },
  {
   "@type":"SoftwareApplication",
   "@id":`${PUBLIC_SITE_ORIGIN}/#application`,
   name:"Bankverto",
   url:PUBLIC_SITE_ORIGIN,
   description:HOME_DESCRIPTION,
   applicationCategory:"FinanceApplication",
   operatingSystem:"Web browser",
   inLanguage:"en-IN",
   isAccessibleForFree:true,
   featureList:[
    "Bank statement processing",
    "Transaction review and correction",
    "Spending analytics and account-level insights",
    "Monthly budgets and subscriptions",
    "Manual net worth and debt planning",
    "Excel, CSV and plan-enabled JSON exports",
    "CA client workspaces and statement review",
    "CA practice reports and invoice matching",
   ],
  },
 ],
} as const;

/** Preserve valid JSON while ensuring a description cannot inject HTML tags. */
export function safeJsonLd(data:unknown):string{
 return JSON.stringify(data).replace(/</g,"\\u003c");
}
