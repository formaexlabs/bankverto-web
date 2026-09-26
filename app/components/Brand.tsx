import Link from "next/link";

type BrandProps={href?:string;compact?:boolean;className?:string};

/** A typographic identity: no decorative bank icon competing with the product. */
export default function Brand({href="/",compact=false,className=""}:BrandProps){
 return <Link className={`brand-lockup ${compact?"brand-lockup-compact":""} ${className}`.trim()} href={href} aria-label="Bankverto home">
  {compact?<span className="brand-short" aria-hidden="true">bv<span>.</span></span>:<span className="brand-word">Bankverto<span aria-hidden="true">.</span></span>}
 </Link>;
}
