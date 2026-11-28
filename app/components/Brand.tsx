import Link from "next/link";

type BrandProps={href?:string;compact?:boolean;className?:string};

export function BrandMark({className=""}:{className?:string}){
 return <svg className={`brand-symbol ${className}`.trim()} viewBox="0 0 36 36" fill="none" aria-hidden="true">
  <path className="brand-symbol-frame" d="M4 5h16l11 11-11 11h-9l11-11-5-5H4V5Z"/>
  <path className="brand-symbol-flow" d="M32 31H16L5 20l11-11h9L14 20l5 5h13v6Z"/>
 </svg>;
}

export default function Brand({href="/",compact=false,className=""}:BrandProps){
 return <Link className={`brand-lockup ${compact?"brand-lockup-compact":""} ${className}`.trim()} href={href} aria-label="BankVerto home"><BrandMark/>{!compact&&<span className="brand-word">Bankverto</span>}</Link>;
}
