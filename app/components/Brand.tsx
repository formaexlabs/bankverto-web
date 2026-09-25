import Link from "next/link";

type BrandProps={href?:string;compact?:boolean;className?:string};

export function BrandSymbol({className=""}:{className?:string}){
  return <svg className={`brand-symbol ${className}`.trim()} viewBox="0 0 40 40" role="img" aria-label="Bankverto symbol">
    <path fill="currentColor" d="M6 4h16c8.4 0 13 3.7 13 10 0 3.3-1.6 5.8-4.6 7.1C34 22.5 36 25 36 28.7 36 35.6 31.1 39 22.3 39H6V4Zm8 7v7h7.5c3.4 0 5-1.2 5-3.6S25 11 21.5 11H14Zm0 14v7h8.2c3.5 0 5.2-1.1 5.2-3.5 0-2.3-1.7-3.5-5.2-3.5H14Z"/>
    <path fill="var(--orange)" d="M3 20h16.2l4.2 3.9H3z"/>
  </svg>;
}

export default function Brand({href="/",compact=false,className=""}:BrandProps){
  return <Link className={`brand-lockup ${compact?"brand-lockup-compact":""} ${className}`.trim()} href={href} aria-label="Bankverto home"><BrandSymbol/>{!compact&&<span className="brand-word">Bankverto</span>}</Link>;
}
