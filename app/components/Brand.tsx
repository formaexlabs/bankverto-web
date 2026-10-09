import Link from "next/link";

type BrandProps={href?:string;compact?:boolean;className?:string};

export function BrandMark({className=""}:{className?:string}){
 return <svg className={`brand-symbol ${className}`.trim()} viewBox="0 0 36 36" fill="none" aria-hidden="true">
  <path className="brand-symbol-frame" fillRule="evenodd" d="M5 4h14c7 0 11 3.5 11 8.5 0 3-1.5 5-4 6.5 3 1.2 5 3.5 5 6.5 0 5-4 8.5-11 8.5H5V4Zm6 6v6h8c3 0 5-1 5-3s-2-3-5-3h-8Zm0 12v6h9c3 0 5-1 5-3s-2-3-5-3h-9Z"/>
  <path className="brand-symbol-flow" d="M5 16h6v6H5z"/>
 </svg>;
}

export default function Brand({href="/",compact=false,className=""}:BrandProps){
 return <Link className={`brand-lockup ${compact?"brand-lockup-compact":""} ${className}`.trim()} href={href} aria-label="Bankverto home"><BrandMark/>{!compact&&<span className="brand-word">Bankverto</span>}</Link>;
}
