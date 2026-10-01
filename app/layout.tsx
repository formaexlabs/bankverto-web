import type {Metadata,Viewport} from "next";
import "./globals.css";
import "./styles/marketing-auth.css";
import "./styles/product-core-1.css";
import "./styles/product-core-2.css";
import "./styles/product-core-3.css";
import "./styles/ca-workflows.css";
import "./styles/statement-footer.css";
import "./styles/responsive-1180.css";
import "./styles/responsive-920.css";
import "./styles/responsive-660.css";
import "./styles/responsive-global.css";
import "./styles/route-refinements.css";
import "./styles/mobile-hardening.css";
import PersistentShell from "./components/PersistentShell";

export const metadata:Metadata={
 title:"Bankverto — Financial data, made reviewable",
 description:"Securely turn bank statements into structured, reviewable financial data.",
 icons:{icon:[{url:"/icon.svg",type:"image/svg+xml"}],shortcut:"/icon.svg"},
};

export const viewport:Viewport={width:"device-width",initialScale:1,viewportFit:"cover",themeColor:"#f7f6f2"};

export default function RootLayout({children}:{children:React.ReactNode}){
 return <html lang="en"><body><PersistentShell>{children}</PersistentShell></body></html>;
}
