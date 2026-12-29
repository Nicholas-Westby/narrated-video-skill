// Four games share the frame, and on the page a switch shows one of them alone: views: with focus: 2 x 2 in dice.md.
import type {DrawCustom} from "../../narrated-video/scripts/lib/scenes/common.ts"
export const seamless=true
export const names=["Sun","Leaf","Star","Moon"],cycle=[0,1,3,2]
export const faces=[[0,0,4,4,4,4],[3,3,3,3,3,3],[1,1,1,5,5,5],[2,2,2,2,6,6]]
export const counter=(i:number)=>cycle[(cycle.indexOf(i)+3)%4]
const colors=["#FF8260","#83EAB4","#FFCE60","#D0ADFF"]
const navy="#11152A",cream="#FFF0CB",sky="#65C7FF",gold="#FFCF54"
const tile={x:0,y:0,w:960,h:460}
const sin=Math.sin,cos=Math.cos,T=2*Math.PI
type P=[number,number]
export const draw:DrawCustom=(p,s)=>{
 const place=(x:number,y:number,f:()=>void,how={})=>p.place(x,y,f,how)
 const g=p.g,at=(n:string,d=.56,off=0)=>p.p(p.when(n)+off,d,'inOutSine')
 const turn=p.through({spin:0,'spin + 4':1.3,'spin + 7':2,keep:2,across:2.25},{ease:'inOutSine'})
 const open=at("keep",.92),end=at("loop",.92,-.2),z=open
 const main=(text:string,x:number,y:number,n:number,color=cream)=>p.label(text,x,y,n,{color,family:"Fraunces",weight:790})
 const sub=(text:string,x:number,y:number,n:number,color=cream)=>p.label(text,x,y,n,{color,weight:800})
 const disc=(x:number,y:number,r:number,fill:string)=>p.disc(x,y,r,{fill})
 const rect=(x:number,y:number,w:number,h:number,fill:string,r=10)=>p.box({x,y,w,h},r,fill)
 function star(x:number,y:number,k:number,color=gold){
   p.shape(Array.from({length:10},(_,i)=>[x+sin(i*T/10)*k*(i%2?.48:1),y-cos(i*T/10)*k*(i%2?.48:1)]),color)
 }
 // Orthographic enamel cubes. Three basis vectors define the orientation. Every face owns one number.
 function die(i:number,x:number,y:number,r:number,yaw:number){
   const v=-.52+.12*sin(yaw*2.3),c=cos(yaw),u=sin(yaw),b=cos(v),h=sin(v)
   const axes=[[c,u*h,-u*b],[0,b,h],[u,-c*h,c*b]]
   place(x,y,()=>{
     g.fillStyle="#070C2385";g.beginPath();g.ellipse(0,1.39*r,1.19*r,.23*r,0,0,T);g.fill()
     for(let j=0;j<3;j++){
       const [cx,cy,depth]=axes[j],d=depth>0?1:-1
       const a=axes[j===0?2:0],b=axes[j===1?2:1],flip=j===2?d:-d
       if(Math.abs(depth)<1e-5)continue
       g.save();g.transform(a[0]*flip,a[1]*flip,b[0],b[1],r*cx*d,r*cy*d)
       rect(-r-1,-r-1,2*r+2,2*r+2,colors[i],r*.12)
       rect(-r-1,-r-1,2*r+2,2*r+2,j===1?'#FFFFFF43':j===0?'#1A0C324D':'#25143510',r*.1)
       p.box({x:-.87*r,y:-.87*r,w:1.74*r,h:1.74*r},.18*r,undefined,'#24164177',r*.034)
       const n=faces[i][[0,5,2,3,1,4][j*2+(depth>0?1:0)]]
       g.fillStyle=navy;g.font='800 '+1.43*r+'px "NV Fraunces"';g.textBaseline='middle';g.textAlign='center';g.fillText(String(n),0,-.05*r)
       if(n===6)rect(-.33*r,.62*r,.66*r,.05*r,navy,.02*r)
       g.restore()
     }
   })
 }
 // The rows on the left of a table belong to the house. Columns across the top belong to you.
 function game(i:number){
   const j=counter(i),mine=at('mine',.6),lines=colors[i]
   const slots=p.cells({x:484,y:98,w:342,h:324},6,6,5)
   const won=slots.filter(({col,row})=>faces[j][row]>faces[i][col]).length
   rect(0,0,960,460,navy,0)
   const fill=p.fade([0,0],[850,420],[['#5C2C3C','#163E42','#54412A','#403260'][i],'#202039'])
   p.box({x:15,y:12,w:930,h:436},33,fill,lines,4)
   p.box({x:26,y:23,w:908,h:414},26,undefined,lines+'58',2)
   for(let k=0;k<4;k++)star(k&1?909:51,k&2?413:47,10,lines)
   place(0,0,()=>{
     for(let k=0;k<42;k++){
       const a=k*T/42,ax=cos(a),ay=sin(a),r=153+(k%3?7:21)
       p.line([[223+ax*141,222+ay*141],[223+ax*r,222+ay*r]],{width:k%3?2:4,color:lines+'77'})
     }
     main(names[i],617,153,87,lines)
     for(const cell of p.cells({x:379,y:238,w:480,h:78},6,1,9)){
       rect(cell.x,cell.y,cell.w,cell.h,navy,15)
       sub(String(faces[i][cell.col]),cell.cx,cell.cy-2,52,cream)
     }
   },{alpha:1-z})
   die(i,223-112*z,222-114*z,86-44*z,-.62+turn*T+(i%2?.1:0))
   if(!z)return
   place(0,0,()=>{
     sub("YOU",255,82,30,sky);main(names[i],255,127,55,lines)
     place(0,0,()=>{
       die(j,111,254,42,-.57+(1-mine)*2)
       sub("ME",255,226,30,gold);main(names[j],255,271,55,colors[j])
     },{alpha:mine})
     for(let k=0;k<6;k++){
       const value=(d:number,x:number,y:number,q:number)=>place(x,y,()=>sub(String(faces[d][k]),0,0,39,colors[d]),{alpha:q})
       value(i,slots[k].cx,62,at('across',.25,k*.14))
       value(j,445,slots[6*k].cy,at('side',.28,k*.11))
     }
     let dots=0,stars=0
     slots.forEach(({x,y,w,h,cx,cy,col,row},n)=>{
       const win=faces[j][row]>faces[i][col]
       const mark=at(win?'gold':'blue',.26,n*.036)
       rect(x,y,w,h,mark>.5?(win?"#624435":"#234767"):navy,6)
       if(!mark)return
       if(win){star(cx,cy,19*mark);stars++}
       else {disc(cx,cy,14*mark,sky);dots++}
     })
     if(dots&&!at('count')){disc(91,374,14,sky);sub(String(dots),152,371,53,sky)}
     if(stars&&!at('count')){star(245,374,22);sub(String(stars),306,371,53,gold)}
     const fraction=at('count'),odds=at('odds')
     if(fraction)place(0,0,()=>{
       rect(47,327,340,93,navy,18);star(93,374,24)
       const n=slots.length,small=n-won
       sub(odds>.5?won/small+" in "+n/small:won+" / "+n,240,369,52,gold)
     },{alpha:fraction})
   },{alpha:z})
 }
 rect(0,0,1920,1080,navy,0)
 place(0,0,()=>(s.parts??p.cells({x:0,y:0,w:1920,h:942},2,2)).forEach((screen,i)=>p.frame(tile,screen,()=>game(i))),{alpha:1-end})
 if(end)place(0,0,()=>{
   rect(0,0,1920,944,navy,0)
   for(let i=0;i<4;i++){
     const xy:P[]=[[394,233],[1526,233],[1526,687],[394,687]]
     const a=xy[i],b=xy[(i+1)%4],dx=Math.sign(b[0]-a[0]),dy=Math.sign(b[1]-a[1])
     const q=at(names[cycle[i]].toLowerCase(),.79)
     const from:P=[a[0]+dx*308,a[1]+dy*132],to:P=[b[0]-dx*308,b[1]-dy*132]
     const k=cycle[i],col=colors[k]
     p.box({x:a[0]-271,y:a[1]-103,w:542,h:206},49,"#21243E",col,5)
     die(k,a[0]-148,a[1],52,-.62+turn*T)
     main(names[k],a[0]+75,a[1]-2,86,col)
     if(q>0){
       const route=p.arrow(from,to,{p:q,width:13,color:col})
       if(q<1)p.trail(q,.13,f=>disc(...route.at(f),14,col),6)
     }
   }
   main("2 in 3",960,413,144,gold)
   sub("CHANCE OF WINNING",960,551,39)
 },{alpha:end})
}
