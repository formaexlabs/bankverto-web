import Link from "next/link";

type BrandProps={
  href?:string;
  compact?:boolean;
  className?:string;
};

export function BrandSymbol({className=""}:{className?:string}){
  return <svg className={`brand-symbol ${className}`.trim()} viewBox="0 0 40 40" role="img" aria-label="Bankverto">
    <path className="brand-symbol-frame" d="M7.5 5.5h15.2c6.2 0 10 3.1 10 8 0 2.9-1.5 5.2-4.2 6.5 3.6 1.1 5.5 3.5 5.5 7.1 0 5.1-4.1 7.4-10.8 7.4H7.5v-29Z"/>
    <path className="brand-symbol-cut" d="M14 11.5h8.4c2.3 0 3.6 1 3.6 2.8 0 1.9-1.4 2.9-3.8 2.9H14v-5.7Zm0 11.4h9.7c2.4 0 3.7 1 3.7 2.8 0 1.9-1.4 2.8-4.1 2.8H14v-5.6Z"/>
    <path className="brand-symbol-flow" d="M3.5 18.9h19.2l-3.4-3.3 2.3-2.2 7.3 7.4-7.3 7.4-2.3-2.3 3.4-3.2H3.5v-3.8Z"/>
  </svg>;
}

export default function Brand({href="/",compact=false,className=""}:BrandProps){
  return <Link className={`brand-lockup ${compact?"brand-lockup-compact":""} ${className}`.trim()} href={href} aria-label="Bankverto home">
    <BrandSymbol />
    {!compact&&<span className="brand-word">Bankverto</span>}
  </Link>;
}
