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
    <div style={{
      display:"flex",alignItems:"center",justifyContent:"center",
      width:68,height:68,borderRadius:14,backgroundColor:"#171c1b",
      color:"#fa7046",fontSize:52,fontWeight:800,
    }}>↗</div>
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
