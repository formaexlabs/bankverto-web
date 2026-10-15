import {ImageResponse} from "next/og";

export const alt="Bankverto — financial records, made reviewable";
export const size={width:1200,height:630};
export const contentType="image/png";

/** Static, branded share preview. No user records, ratings or paid promises. */
export default function Image(){
 return new ImageResponse(
  <div style={{
    width:"100%",height:"100%",display:"flex",flexDirection:"column",
    justifyContent:"space-between",padding:"72px 82px",
    backgroundColor:"#f8f8f5",color:"#171c1b",
    borderTop:"12px solid #e85b2c",
  }}>
   <div style={{display:"flex",alignItems:"center",gap:22}}>
    <svg width="68" height="68" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <path d="M4 5h16l11 11-11 11h-9l11-11-5-5H4V5Z" fill="#171c1b"/>
      <path d="M32 31H16L5 20l11-11h9L14 20l5 5h13v6Z" fill="#e85b2c"/>
    </svg>
    <div style={{display:"flex",fontSize:47,fontWeight:700,letterSpacing:"-0.05em"}}>Bankverto</div>
   </div>
   <div style={{display:"flex",flexDirection:"column",gap:22}}>
    <div style={{display:"flex",fontSize:65,lineHeight:1.08,fontWeight:700,letterSpacing:"-0.055em"}}>
      Financial records,
    </div>
    <div style={{display:"flex",fontSize:65,lineHeight:1.08,fontWeight:700,letterSpacing:"-0.055em"}}>
      made reviewable.
    </div>
    <div style={{display:"flex",fontSize:25,color:"#56615e",marginTop:8}}>
      Personal finance and CA practice workspaces
    </div>
   </div>
  </div>,
  {...size},
 );
}
