function landscape(el,n,wide=false){
 const c=el.getContext('2d'),w=el.width=wide?1800:320,h=el.height=wide?420:435
 let seed=83+n*193
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 let [sky,ink,sun]=wide?['#e9eee1','#27594e','#d79366']:[['#eedcb5','#715330','#cc623d'],['#f3d6c9','#873e49','#c46455'],['#d9e6de','#2a6057','#d69766'],['#c9d6df','#263e58','#ae5137'],['#d9d4e5','#534366','#b87760'],['#dfdfbd','#41523c','#c67946']][n%6]
 c.fillStyle=sky;c.fillRect(0,0,w,h)
 const circle=(x,y,r,col)=>{c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,7);c.fill()}
 c.beginPath();c.fillStyle=sun
 c.ellipse(w*(wide?.735:.31),h*(wide?.31:.42),wide?49*w*el.clientHeight/(h*el.clientWidth):34,wide?49:34,0,0,7);c.fill()
 const line=(a,b,d,e,l)=>{c.lineWidth=l;c.strokeStyle=ink;c.beginPath();c.moveTo(a,b);c.lineTo(d,e);c.stroke()}
 function pine(x,y,s){
  line(x,y,x-3*s,y-100*s,3*s)
  for(let k=0;k<13;k++){
   let a=(k%2?1:-1)*(29-1.9*k)*s,b=y-(35+k*5)*s
   line(x-2*s,b,x+a,b-8*s,s*1.7)
   for(let m=0;m<25;m++)circle(x+a+(rand()-.5)*s*22,b-(6+rand()*7)*s,(1+rand()*3)*s,ink)
  }
 }
 for(let j=0;j<5;j++){
  let phase=rand()*7,off=0
  c.beginPath();c.moveTo(0,h)
  for(let x=0;x<=w;x++){
   off=off*.968+rand()*3.4-1.7
   let t=x/w,y=h*(.52+j*.098)+(wide?70:38)*Math.sin(t*(wide?13:5)+phase)+Math.sin(x/33+phase)*10+off
   if(wide)y+=Math.max(0,.64-t)*510
   c.lineTo(x,y)
   if(j===4&&x%7===0&&rand()<.53)c.lineTo(x,y-rand()*13)
  }
  c.lineTo(w,h);c.closePath();c.globalAlpha=[.13,.2,.28,.48,.77][j];c.fillStyle=ink;c.fill()
  c.globalAlpha=1
 }
 if(wide){for(let k=0;k<22;k++)pine(w-7-rand()*235,420-rand()*65, .45+rand()*1.65)}
 else for(let k=0;k<8;k++)pine(rand()*142,h+rand()*35,.5+rand()*1.2)
 for(let k=0;k<5;k++){let x=w*(wide?.61:.21)+rand()*(wide?137:80),y=h*(wide?.23:.26)+rand()*50;line(x-9,y-4,x,y,1.6);line(x,y,x+7,y-6,1.6)}
 if(wide){let g=c.createLinearGradient(0,0,w*.68,0);g.addColorStop(0,sky);g.addColorStop(.45,sky);g.addColorStop(1,sky+'00');c.fillStyle=g;c.fillRect(0,0,w,h)}
 let pixels=c.getImageData(0,0,w,h),d=pixels.data
 for(let i=0;i<d.length;i+=4){let v=rand()*14-7;d[i]+=v;d[i+1]+=v;d[i+2]+=v}c.putImageData(pixels,0,0)
}
