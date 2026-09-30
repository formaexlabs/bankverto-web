import Link from "next/link";

type BrandProps={href?:string;compact?:boolean;className?:string};

export function BrandMark({className=""}:{className?:string}){
 return <svg className={`brand-symbol ${className}`.trim()} viewBox="0 0 36 36" fill="none" aria-hidden="true">
  <path className="brand-symbol-frame" d="M4 3.5h12.5v5H9v19h7.5v5H4v-29Zm15.5 0H32v29H19.5v-5H27v-19h-7.5v-5Z"/>
  <path className="brand-symbol-flow" d="M12 11.5h12v4H12v-4Zm0 8.5h8.2l4 4H12v-4Z"/>
 </svg>;
}

export default function Brand({href="/",compact=false,className=""}:BrandProps){
 return <Link className={`brand-lockup ${compact?"brand-lockup-compact":""} ${className}`.trim()} href={href} aria-label="Bankverto home"><BrandMark/>{!compact&&<span className="brand-word">Bankverto</span>}</Link>;
}
