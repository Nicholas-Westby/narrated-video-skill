// At 24 kHz, strike the brass punch on the exact edge of each event after the opening frame.
// A short rail rumble, a spring and two bogies. Everything, including the noise, is repeatable.
const rate=24000,d=49.8,a=new Float32Array(rate*d)
let seed=29103
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2147483648)-1
const sine=(hz:number,s:number)=>Math.sin(2*Math.PI*hz*s)
for(const event of [4,16,20,32,36,48]){
 const at=event*rate
 let lo=0,hi=0
 for(let i=-14400;i<34700;i++){
  const t=i/rate,h=rand()
  lo+=.055*(h-lo);hi+=.37*(h-hi)
  const body=Math.exp(-(((t-.35)/.39)**2))
  let v=body*(lo*.33+hi*.041+.014*sine(67-4*t,t))
  for(const axle of [.045,.195,.339,.489,.645,.79]){
    const s=t-axle
    if(s>0&&s<.12)v+=(sine(112,s)*.18+hi*.19)*Math.exp(-s*54)
  }
  if(i>=0){
   const j=t-.065
   v+=(.43*sine(846,t)+.17*sine(1608,t)+.08*sine(2804,t))*Math.exp(-t*9.4)
   v+=.55*h*Math.exp(-t*128)
   if(j>0)v+=(hi*.29+.25*sine(269,j))*Math.exp(-j*58)
  }
  a[at+i]=v*.054
 }
}
export const pass={rate,samples:a}
