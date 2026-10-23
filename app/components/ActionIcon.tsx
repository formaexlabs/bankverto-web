import {ArrowDown,ArrowLeft,ArrowRight,ArrowUp,ArrowUpRight,ArrowDownToLine,ArrowUpFromLine,ArrowLeftRight,Menu,X,ChevronDown,Eye,EyeOff,SlidersHorizontal} from 'lucide-react';

const icons={
 external:ArrowUpRight,forward:ArrowRight,back:ArrowLeft,down:ArrowDown,up:ArrowUp,
 download:ArrowDownToLine,upload:ArrowUpFromLine,scroll:ArrowLeftRight,menu:Menu,close:X,
 disclosure:ChevronDown,visible:Eye,hidden:EyeOff,filters:SlidersHorizontal,
};

/** Decorative action icons share one family, size and optical weight.
 * Keep the action's visible text (or accessible name) on its parent control. */
export default function ActionIcon({name,size=16,className=''}:{name:keyof typeof icons;size?:number;className?:string}){
 const Icon=icons[name];
 return <Icon className={`ui-icon ${className}`.trim()} size={size} strokeWidth={2} aria-hidden="true" focusable="false"/>;
}
