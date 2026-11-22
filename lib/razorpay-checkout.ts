export type CheckoutResult={
 razorpay_payment_id:string;
 razorpay_signature:string;
 razorpay_order_id?:string;
 razorpay_subscription_id?:string;
};

type CheckoutInstance={
 open:()=>void;
 close:()=>void;
 on:(event:'payment.failed',handler:()=>void)=>void;
};

declare global{
 interface Window{Razorpay?:new(options:Record<string,unknown>)=>CheckoutInstance}
}

let loading:Promise<void>|null=null;

/** Load only when checkout is requested; a blocked provider must not hang the UI. */
export function loadRazorpayCheckout():Promise<void>{
 if(window.Razorpay)return Promise.resolve();
 if(loading)return loading;
 loading=new Promise<void>((resolve,reject)=>{
  const script=document.createElement('script');
  script.src='https://checkout.razorpay.com/v1/checkout.js';
  let finished=false;
  const finish=(error?:Error)=>{
   if(finished)return;
   finished=true;
   clearTimeout(timer);
   script.onload=null;
   script.onerror=null;
   if(error){script.remove();reject(error)}else resolve();
  };
  const timer=setTimeout(()=>finish(Error('Payment checkout took too long to load. Please retry.')),15000);
  script.onload=()=>finish(window.Razorpay?undefined:Error('Payment checkout is unavailable. Please retry.'));
  script.onerror=()=>finish(Error('Payment checkout could not load. Please retry.'));
  try{document.head.appendChild(script)}catch{finish(Error('Payment checkout could not load. Please retry.'))}
 }).finally(()=>{loading=null});
 return loading;
}

export class CheckoutDismissed extends Error{
 constructor(){super('Checkout was closed.');this.name='CheckoutDismissed'}
}

/** Resolve once, before any dismiss event can unlock a verifying payment. */
export function openRazorpayCheckout(options:Record<string,unknown>):Promise<CheckoutResult>{
 return new Promise((resolve,reject)=>{
  if(!window.Razorpay){reject(Error('Payment checkout is unavailable.'));return}
  let settled=false;
  let attemptFailure:Error|null=null;
  const fail=(error:Error)=>{if(!settled){settled=true;reject(error)}};
  const checkout=new window.Razorpay({...options,
   image:"https://bankverto.com/icon-192.png",
   handler:(result:CheckoutResult)=>{
    if(settled)return;
    if(!result||typeof result.razorpay_payment_id!=='string'||!result.razorpay_payment_id
      ||typeof result.razorpay_signature!=='string'||!result.razorpay_signature){
     fail(Error('Payment confirmation is pending. Check Billing before paying again.'));return;
    }
    settled=true;resolve(result);
   },
   modal:{ondismiss:()=>fail(attemptFailure||new CheckoutDismissed())},
  });
  checkout.on('payment.failed',()=>{
   if(settled)return;
   // An attempt can fail while Razorpay still offers retry in the same checkout.
   // Keep the purchase locked until success or dismissal; never expose provider details.
   attemptFailure=Error('Payment failed. Check Billing before starting another payment.');
  });
  checkout.open();
 });
}
