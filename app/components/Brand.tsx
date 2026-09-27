import Link from "next/link";
type BrandProps={href?:string;compact?:boolean;className?:string};
export function BrandMark(){return <svg className="brand-symbol" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path fill="currentColor" d="M3 3h7v26H3z"/><path fill="var(--brand-slate,#607d8b)" d="M13 5h10l6 6v3H13z"/><path fill="var(--orange,#b84929)" d="M13 18h10l6 6v3H13z"/></svg>}
export default function Brand({href="/",compact=false,className=""}:BrandProps){return <Link className={`brand-lockup ${compact?"brand-lockup-compact":""} ${className}`.trim()} href={href} aria-label="Bankverto home"><BrandMark/>{!compact&&<span className="brand-word">Bankverto</span>}</Link>}
