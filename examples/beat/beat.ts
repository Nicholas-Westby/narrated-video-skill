// The film is the experiment. Times below are media seconds, not wall time. The film is wide.
export const seamless=true
const gate=680,speed=815
const arrivals=[0,4,16,20,32,36,48]
const ink='#162333',blue='#174C60',pine='#18394A',sea='#167875',water='#89E1D2',peach='#FFAC73'
const paper='#FFE6AC',cream='#FFF4CF',red='#BC4031',sienna='#862E2C',copper='#F27647',gold='#FFCA55'
const pi=Math.PI,T=pi*2,sin=Math.sin,cos=Math.cos
const sat=(v:number)=>Math.max(0,Math.min(1,v)),rise=(v:number)=>(1-cos(pi*sat(v)))/2
const lerp=(a:number,b:number,f:number)=>a+(b-a)*f
const noise=(x:number)=>{const n=sin(x*73.845)*425.03;return n-Math.floor(n)}
type Pair=[number,number]
export function draw(p:any,scene:any,_area:any,view:any){
 const t=p.clock.live(),g=p.g,stops:Record<string,number>={}
 for(const s of view.video.scenes)for(const i of s.items)stops[i.label]=i.cue
 const when=(n:string)=>stops[n]??1e4
 const q=(n:string,d=.48,off=0)=>rise((t-when(n)-off)/d),test=scene.dial!==undefined
 const last=arrivals.filter(n=>n<=t+.000001).at(-1)??0,age=Math.max(0,t-last)
 const focus=q('down',1.35,-.24),unroll=q('small',1.25,-.91)
 const display=(v:number)=>v.toString().padStart(2,'0')
 const act=(a:number,f:()=>void)=>{if(a<.001)return;g.save();g.globalAlpha*=sat(a);f();g.restore()}
 const move=(x:number,y:number,k:number,f:()=>void)=>{g.save();g.translate(x,y);g.scale(k,k);f();g.restore()}
 const box=(x:number,y:number,w:number,h:number,c:any,r=0)=>{
   g.fillStyle=c;if(!r)g.fillRect(x,y,w,h);else{g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}}
 const dot=(x:number,y:number,r:number,c:string,ry=r)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,r,ry,0,0,T);g.fill()}
 function line(x:number,y:number,u:number,v:number,c:string,w=4){g.strokeStyle=c;g.lineWidth=w;g.lineCap='round';g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()}
 function poly(a:Pair[],c:string){g.beginPath();for(const [x,y] of a)g.lineTo(x,y);g.closePath();g.fillStyle=c;g.fill()}
 function bez(a:number[],c:string,w:number){g.strokeStyle=c;g.lineWidth=w;g.lineCap='round';g.beginPath();g.moveTo(a[0],a[1]);g.bezierCurveTo(...a.slice(2));g.stroke()}
 const txt=(s:string,x:number,y:number,n:number,c=cream,font='Figtree',bold=750,limit=1800)=>{
   g.font=bold+' '+n+'px "NV '+font+'"';g.fillStyle=c;g.textAlign='center';g.textBaseline='middle';g.fillText(s,x,y,limit)}
 const serif='Fraunces',digits='JetBrains Mono'
 const grad=(y:number,h:number,...cols:string[])=>{const b=g.createLinearGradient(0,y,0,y+h);cols.forEach((c,i)=>b.addColorStop(i/(cols.length-1),c));return b}
 function pineTree(x:number,y:number,h:number,c:string){
   box(x-h*.018,y-h*.8,h*.036,h,c)
   for(let i=0;i<4;i++){const a=y-h*(1-i*.178),b=h*(.125+i*.032)
     poly([[x,a],[x+b,a+h*.41],[x,a+h*.34],[x-b,a+h*.41]],c)}
 }
 function hills(k:number,y:number,amp:number,c:string){
   const shape:Pair[]=[]
   for(let j=-1;j<=71;j++){const x=j*28
     shape.push([x,y+amp*(sin(x*.008+k*1.7)*.4+sin(x*.0035-k*3.5)*.53+noise(k*92+j)*.15)])}
   shape.push([2000,600],[-100,600]);poly(shape,c)
 }
 function sky(){
   box(0,0,1920,643,grad(0,410,'#815182','#DF7476','#FFAF70','#FFDA8A'))
   const x=1445-2.25*t,y=137+1.7*t
   dot(x,y,143,'#FFF1BA2D');dot(x,y,122,'#FFF1B951');dot(x,y,106,'#FFF5C5')
   for(let i=0;i<17;i++){
     const cx=(noise(i+8)*2610+(9+5*noise(i))*t)%2610-390,cy=29+noise(i+42)*206
     const w=55+noise(i+61)*255
     box(cx,cy,w,5+noise(i+2)*9,'#FFD994A0',8);box(cx+w*.46,cy-7,w*.36,14,'#FFDC9A9A',6)
   }
   hills(1,297,97,'#BD6373')
   // A snowy pass beyond the lake. The right-hand slopes are lit by the setting sun.
   poly([[338,407],[624,259],[668,266],[808,164],[832,171],[910,107],[982,149],[1007,181],[1039,177],[1297,379]],'#824D71')
   poly([[910,107],[983,149],[1007,181],[1039,177],[1207,305],[1073,257],[1054,276],[960,191],[982,231],[906,168]],'#E78468')
   poly([[717,232],[808,164],[832,171],[910,107],[981,149],[1007,181],[1039,177],[1095,220],[1020,197],[1002,213],[944,158],[948,180],[913,148],[864,181],[864,163],[806,199],[812,184]],'#FFE1AD')
   hills(2,341,73,'#694468');hills(3,374,42,'#4E4161')
   box(0,380,1920,254,grad(380,209,'#FEAD6B','#D8816D','#665379'))
   for(let i=0;i<62;i++){
     const z=noise(i)*154
     box(x+(noise(i+36)-.5)*(350-z)+16*sin(.96*t+i),386+z,25+noise(i+63)*99,4,'#FFEFA889',2)
   }
   poly([[0,386],[442,405],[538,459],[834,554],[0,573]],'#463757')
   poly([[1519,396],[1789,383],[1920,371],[1920,595],[1160,553]],'#463757')
   for(let i=0;i<36;i++){const x=i<15?i*32:1550+(i-15)*23
     pineTree(x,414+noise(i)*37,47+noise(i+3)*96,'#463757')}
   for(let i=0;i<8;i++){const x=i<3?i*98:1770+(i-3)*55;pineTree(x,486,199+noise(i)*126,'#2C2C49')}
   // The flock slowly crosses the sky while Gus waits.
   for(let i=0;i<6;i++){
     const x=1765-28*t+59*i,y=102+21*sin(t*.28)+Math.abs(i-2)*19
     const w=14+noise(i)*7,h=8+sin(t*5+.8*i)*8
     bez([x-w,y-h,x-w*.5,y-h-3,x-4,y-5,x,y],pine,3.5)
     bez([x,y,x+5,y-6,x+w*.6,y-h-3,x+w,y-h],pine,3.5)
   }
 }
 function viaduct(){
   // Cut arches with a stripe of reflected light underneath.
   for(let i=-1;i<=6;i++){
     const x=i*350+45
     g.fillStyle=pine;g.beginPath();g.moveTo(x-175,510);g.lineTo(x+175,510);g.lineTo(x+175,675)
     g.lineTo(x+143,675);g.arc(x,675,143,0,-pi,true);g.lineTo(x-175,675);g.fill()
     for(let j=1;j<10;j++){const a=j*pi/10;line(x+146*cos(a),675-146*sin(a),x+161*cos(a),675-161*sin(a),blue,6)}
     box(x+143,565,12,111,'#446377')
   }
   box(0,481,1920,61,ink);box(0,499,1920,14,'#628793');box(0,511,1920,6,'#244451');box(0,478,1920,7,cream)
   for(let i=0;i<1920;i+=41){box(i,483,22,10,'#885145');dot(i+11,527,3,'#A98B70')}
   for(let i=0;i<20;i++){const x=20+i*111;box(x,595,6,46,ink)}
   box(0,588,1920,7,ink);box(0,607,1920,4,ink)
 }
 function train(event:number){
   const dt=t-event,head=gate+dt*speed
   if(head< -60||head>3270)return
   // Expanding puffs are released at the stack, then drift with the valley wind.
   for(let i=0;i<12;i++){
     const eventAge=(i+(t*8%1))/8,px=head-84-eventAge*(speed+33),py=303-129*eventAge+sin(i+t)*4
     const r=9+eventAge*50
     act(.89*(1-eventAge/1.5),()=>{dot(px,py,r*1.35,'#FFF1CA',r);dot(px-r*.6,py-r*.5,r*.83,'#FFEAC0')})
   }
   move(head,479,1,()=>{
    function wheel(x:number,r:number){
      const y=-r,phi=head/r
      dot(x,y,r,ink);dot(x,y,r-5,'#C49B69');dot(x,y,r-8,sienna)
      for(let j=0;j<8;j++){
       const a=phi+j*T/8;line(x,y,x+(r-8)*cos(a),y+(r-8)*sin(a),copper,4)}
      dot(x,y,8,ink);dot(x,y,5,cream)
    }
    box(-882,-39,858,15,ink)
    for(const offset of [-891,-619]){
     move(offset,0,1,()=>{
       box(0,-144,257,105,blue,6);box(0,-118,257,49,paper)
       box(0,-70,257,9,cream);box(0,-55,257,7,'#B99C61')
       box(-5,-154,267,22,ink,9);box(2,-154,251,5,'#526576',3)
       for(let i=0;i<6;i++){
         const x=12+i*40
         box(x,-122,32,43,ink,5);box(x+3,-119,26,36,'#FFCF76',4)
         if(i!==3){
          dot(x+14,-104,7,pine);dot(x+13,-87,11,pine,9);box(x+11,-99,6,9,pine)
          if(i%2)box(x+5,-109,19,3,pine)}
         poly([[x+4,-119],[x+14,-119],[x+4,-97]],cream)
       }
       for(const i of [33,78,178,223])wheel(i,22)
     })
    }
    box(-346,-166,121,123,red,5);box(-353,-176,138,15,ink,6);box(-346,-176,123,5,'#B37C62')
    box(-332,-151,92,57,sienna,10);box(-327,-146,82,47,paper,7)
    box(-290,-149,6,54,sienna);dot(-267,-128,11,pine);box(-280,-137,29,5,pine)
    dot(-268,-104,18,pine,11);box(-303,-87,35,18,ink,6);box(-297,-83,23,4,gold)
    box(-240,-133,211,84,grad(-133,84,'#ED774C',red,sienna),29)
    box(-222,-119,168,8,'#FFBD6D',4);box(-219,-83,170,6,peach)
    for(let x of [-210,-156,-102,-49]){box(x,-133,12,75,sienna);box(x,-132,6,72,gold)}
    box(-187,-153,46,22,ink,8);dot(-164,-153,19,gold,9)
    poly([[-96,-131],[-102,-172],[-112,-194],[-54,-194],[-66,-172],[-71,-131]],ink)
    box(-114,-194,61,10,red,3);box(-105,-176,42,6,gold)
    box(-42,-124,24,72,ink,9);dot(-20,-107,16,'#704349');dot(-16,-106,12,gold)
    dot(-12,-106,7,cream)
    box(-347,-61,334,18,ink,4);box(-350,-63,346,8,gold)
    poly([[-58,-49],[-26,-49],[0,-7],[-52,-7]],red)
    for(let i=0;i<3;i++)line(-51+i*10,-46,-45+i*15,-12,sienna,5)
    for(const x of [-305,-223,-141])wheel(x,39)
    wheel(-71,23)
    const a=head/39,dx=19*cos(a),dy=19*sin(a)
    line(-305+dx,-39+dy,-141+dx,-39+dy,ink,16);line(-305+dx,-39+dy,-141+dx,-39+dy,cream,8)
    for(const x of [-305,-223,-141])dot(x+dx,-39+dy,6,gold)
   })
 }
 function semaphore(){
   move(gate,0,1,()=>{
     const live=1-rise((age-.22)/.71)
     box(-8,216,16,287,ink)
     for(let y=270;y<489;y+=49)box(-8,y,16,17,paper)
     box(-27,466,54,37,ink,5)
     g.save();g.translate(0,250);g.rotate(-.68*live)
     box(-18,-16,140,32,ink,6);box(-15,-11,130,22,red,3);box(76,-11,22,22,cream);g.restore()
     dot(0,250,32,ink);dot(0,250,25,'#BE8952');dot(0,250,20,ink)
     dot(0,250,15,'#C34F38')
     act(live,()=>{dot(0,250,15,cream);dot(0,250,45,'#FFF18B43');dot(0,250,58,'#FFF18B18')})
     dot(-5,245,4,cream)
   })
 }
 // Railway sign held by chains.
 function sign(x:number,y:number,w:number,h:number,heading:string,value:string,color=gold,size=86){
   for(const a of [-.34,.34]){
    line(x+w*a,-500,x+w*a,y+10,ink,13);line(x+w*a-3,-500,x+w*a-3,y+10,'#D19351',3)}
   box(x-w/2,y+9,w,h,ink,23);box(x-w/2,y,w,h,pine,23)
   box(x-w/2+8,y+8,w-16,h-16,'#DEA551',17)
   box(x-w/2+12,y+12,w-24,h-24,ink,15)
   for(let a of [-1,1])for(let z of [24,h-24])dot(x+a*(w/2-25),y+z,5,gold)
   txt(heading,x,y+44,31,cream,'Figtree',780,w-85)
   txt(value,x,y+h*.65,size,color,digits,750,w-75)
 }
 function station(){
   sky();viaduct()
   for(const event of arrivals)train(event)
   semaphore()
   sign(296,41,430,196,'F I L M   T I M E','00:'+display(Math.floor(t+.000001)),gold,99)
   const ask=q('ask',.68),bet=q('gus',.5)
   const show=q('average',.7)-q('down',.5,-.45)
   if(show>0)sign(1443,49-(1-show)*260,687,187,ask>.5?'MEAN WAIT':'MEAN GAP',bet>.5?'Gus bets 4 s':ask>.5?'How long?':'(4 + 12) ÷ 2 = 8 s',ask>.5?water:gold,60)
   // A glint on the clock when a punch lands.
   act(1-rise(age/.52),()=>{box(101,59,390,160,'#FFF2A428',8)})
 }
 function ticket(y:number){
   const far=Math.min(t,48),ruler=32*(1+unroll*2)
   const X=(u:number)=>192+u*ruler
   move(0,y,1,()=>{
    box(64,12,1792,245,'#071723',23);box(64,0,1792,246,grad(0,246,'#FFEDC2','#FFDA97'),23)
    for(const x of [64,1856]){dot(x,123,39,ink);for(let j=0;j<9;j++)dot(x===64?138:1782,22+25*j,5,'#B57D55')}
    line(155,20,1765,20,'#CE9464',3);line(155,226,1765,226,'#CE9464',3)
    g.save();g.beginPath();g.rect(154,23,1614,200);g.clip()
    const split=q('stretch',.72,-.85)*(1-unroll)
    for(let i=0;i<49;i++){
      const x=X(i);if(x>1755)break
      line(x,108,x,i%4?117:125,'#B07A56',i%4?3:5)
    }
    box(192,92,1536,8,'#B88558',3)
    box(192,92,Math.min(1536,ruler*far),8,ink,3)
    for(let i=1;i<arrivals.length;i++){
      const a=arrivals[i-1],b=arrivals[i],small=b-a===4,x=X(a),w=(b-a)*ruler
      if(x>=1728)break
      const ready=rise((t-b)/.34)
      const xx=x,ny=139
      const shade=small?sea:red
      act(ready,()=>{
        box(xx+3,ny,w-6,64,shade,7)
        act(small?1:1-split,()=>txt((b-a)+' s',xx+w/2,ny+30,42,cream,digits,800))
        if(!small)act(split,()=>{
          for(let j=0;j<3;j++){
            if(j>0)box(xx+w*j/3-3,ny,6,64,'#FFE0A5')
            txt('4 s',xx+(j+.5)*w/3,ny+30,42,cream,digits,800)
          }
        })
      })
    }
    for(const b of arrivals)if(b<=far+.000001&&X(b)<1765){
      const x=X(b)
      const punch=1-rise((t-b)/.48)
      dot(x,96,20+8*punch,'#AB6C51');dot(x,97,17+8*punch,ink)
      dot(x,96,11+8*punch,punch>.5?gold:pine)
      txt(display(b),x,51,39,ink,digits,800)
    }
    g.restore()
    if(t<48.7){
      const x=X(far)
      act(1-rise((t-48)/.7),()=>{
       line(x,74,x,211,ink,6);line(x,74,x,211,gold,3)
       poly([[x,81],[x-13,64],[x+13,64]],ink)
       dot(x,96,10,gold)
       poly([[x-17,221],[x+17,221],[x,196]],ink)
      })
    }
   })
 }
 function captions(){
   const c=view.plan.captions.find((v:any)=>v.start<=t&&t<v.end)
   if(!c)return
   const who=c.words[0]?.who??'',body=c.words.map((w:any)=>w.w).join(' '),fg=who==='Gus'?peach:water
   const size=50
   g.font='660 '+size+'px "NV Figtree"'
   const n=Math.min(1485,g.measureText(body).width+6),x=(1920-n-157)/2
   box(x,973,130,62,fg,12);txt(who,x+65,1002,36,ink,'Figtree',850)
   txt(body,x+157+n/2,1002,size,cream,'Figtree',660,n)
 }
 function coffee(x:number,y:number,k:number){
   move(x,y,k,()=>{
    for(let i=0;i<3;i++){
     const m=x/95+i*1.4+t*3,dx=(i-1)*37
     bez([dx,-74,dx+22*sin(m),-106,dx-26*cos(m),-145,dx+13*sin(m),-178-12*sin(m)],'#FADCA498',8)}
    dot(0,61,148,sea,22);dot(0,55,148,cream,20);dot(0,53,105,gold,13)
    dot(98,-15,53,paper,45);dot(103,-18,30,ink,25)
    box(-46,45,92,13,paper,4)
    g.beginPath();g.ellipse(0,-54,103,108,0,0,pi);g.fillStyle=cream;g.fill()
    dot(0,-54,103,cream,23);dot(0,-55,92,'#733930',15);dot(0,-53,68,'#A45639',10)
    bez([-98,-29,-58,-11,58,-11,98,-29],copper,9)
    dot(0,12,20,sea,19);txt('5',0,10,28,cream,serif)
   })
 }
 function explain(){
   const z=q('stretch',.8,-.78),tally=q('tally',.45),next=q('tally',.45,1.23)
   act(tally*(1-unroll),()=>{
    txt(z>.5?'Time on the ticket':'Gaps on the ticket',960,409,64,cream,serif)
    for(let i=0;i<2;i++){
      const x=550+820*i
      act(i?next:1,()=>{
       const c=i?peach:water
       txt(z>.5?(i?'36 s':'12 s'):(i?'3 long':'3 short'),x,572,103,c,serif)
       line(x-220,668,x+220,668,c,4)
       txt(z>.5?(i?'¾ of the time':'¼ of the time'):(i?'12 s each':'4 s each'),x,759,63,cream)
      })
    }
   })
   if(unroll<=0)return
   const small=q('small',1.8,.85),large=q('long',1.2,.05),votes=q('chance',.56,-.1),score=q('total',.46,1.43),win=q('result',.46,-.03)
   const end=q('lesson',.64,2.63),chooser=test?rise((t-scene.start)/.34):0
   const y=662,x=(j:number)=>192+j*96,unit=23
   const a=1-votes+chooser
   act(unroll*a,()=>{
    if(!test)txt('WAIT UNTIL THE NEXT PUNCH',960,350,35,paper,'Figtree',780)
    line(192,y,1728,y,'#698696',5)
    for(let j=0;j<=16;j++){
      const xx=x(j)
      line(xx,y,xx,y+11,'#698696',4)
      if(j%4===0)txt(j+' s',xx,y+49,35,cream,digits,700)
    }
    for(const i of [0,1]){
     const left=i?4:0,right=i?16:4,span=right-left,c=i?peach:water
     const a=x(left),b=x(right),h=span*unit,f=i?large:small
     const px=lerp(a,b,f),py=y-h*(1-f)
     if(!f)continue
     poly([[a,y],[a,y-h],[px,py],[px,y]],i?'#6B3D39':'#145157')
     line(a,y,a,y-h,c,6);line(a,y-h,px,py,c,7)
     dot(px,py,10,c);dot(a,y-h,9,c)
     if(!test)txt(span+' s',a+40,y-h-39,38,c,digits,700)
     if(!test)act(i?q('long',.6,1.3):q('small',.6,3.18),()=>{
       for(let xx=a;xx<b-9;xx+=27)line(xx,y-h/2,xx+15,y-h/2,cream,3)
       txt('Mean '+span/2+' s',(a+b)/2,821,61,c,serif)
     })
    }
    if(test){
     const cursor=Math.round(p.dial()*10)/10,j=cursor<=4?4:16,r=j-cursor
     const abscissa=x(cursor),ordinate=y-r*unit
     line(abscissa,296,abscissa,y,gold,5);dot(abscissa,ordinate,21,ink);dot(abscissa,ordinate,13,gold)
     line(abscissa,326,x(j),326,gold,6)
     if(r>.2)poly([[x(j),326],[x(j)-18,314],[x(j)-18,338]],gold)
     const value=(n:number)=>Number(n.toFixed(1))+' s'
     txt('Arrive at '+value(cursor),560,828,62,cream,serif)
     txt('Wait '+value(r),1354,828,72,gold,serif)
    }
   })
   act(votes*(1-chooser),()=>{
    const takeaway=q('lesson',.48)
    txt(takeaway>.5?'Average wait':'Average waits, weighted by time',960,389,60,cream,serif)
    const y=539
    for(let i=0;i<4;i++){
     const xx=384+384*i,emph=q('total',.2,i*.38)-q('total',.29,i*.38+.2)
     act(i?q('chance',.55,1.21):1,()=>{
      box(xx-171,y-65-emph*14,342,130,i?red:sea,15)
      txt(i?'6 s':'2 s',xx,y-5-emph*14,77,cream,digits)
     })
    }
    act(score*(1-end),()=>{
      txt(win>.5?'20 ÷ 4  =':'20 ÷ 4  =  ?',win>.5?718:960,766,88,paper,serif)
      act(win,()=>txt('5 s',1225,763,148,gold,serif,800))
    })
    act(end,()=>{
      txt('5 seconds',744,777,123,gold,serif,790)
      coffee(1364,813,.94)
    })
   })
 }
 box(0,0,1920,1080,ink)
 const pan=631*focus
 move(0,-pan,1,()=>{
   station()
   box(0,628,1920,1000,grad(628,945,'#183C48',ink))
   box(0,628,1920,8,'#AD7450');box(0,630,1920,3,paper)
   ticket(658)
 })
 if(focus>.7)explain()
 box(0,935,1920,145,ink)
 line(96,937,1824,937,'#917355',3)
 for(const x of [96,1824])dot(x,937,7,paper)
 captions()
}

