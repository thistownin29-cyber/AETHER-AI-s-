(()=>{"use strict";
 const reduce=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
 if(reduce||!document.body)return;
 const canvas=document.createElement("canvas");canvas.id="aether-field";canvas.setAttribute("aria-hidden","true");document.body.prepend(canvas);
 const ctx=canvas.getContext("2d",{alpha:true});if(!ctx)return;
 let w=0,h=0,dpr=1,raf=0,last=0,points=[],mouse={x:-9999,y:-9999};
 const count=()=>Math.min(72,Math.max(26,Math.round(innerWidth*innerHeight/23000)));
 const resize=()=>{dpr=Math.min(devicePixelRatio||1,1.5);w=innerWidth;h=innerHeight;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);canvas.style.width=w+"px";canvas.style.height=h+"px";ctx.setTransform(dpr,0,0,dpr,0,0);const n=count();points=Array.from({length:n},(_,i)=>({x:Math.random()*w,y:Math.random()*h,vx:(Math.random()-.5)*.12,vy:(Math.random()-.5)*.12,r:.5+Math.random()*1.25,phase:Math.random()*Math.PI*2}));};
 const draw=now=>{raf=0;if(document.hidden)return;if(now-last<32){raf=requestAnimationFrame(draw);return;}last=now;ctx.clearRect(0,0,w,h);
  for(let i=0;i<points.length;i++){const p=points[i];p.x+=p.vx;p.y+=p.vy;p.phase+=.006;if(p.x<-8)p.x=w+8;if(p.x>w+8)p.x=-8;if(p.y<-8)p.y=h+8;if(p.y>h+8)p.y=-8;
   const dx=mouse.x-p.x,dy=mouse.y-p.y,dist=Math.hypot(dx,dy);if(dist<150){p.x-=dx/dist*.018;p.y-=dy/dist*.018;}
   const alpha=.16+.12*(.5+.5*Math.sin(p.phase));ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fillStyle="rgba(139,231,211,"+alpha+")";ctx.fill();
   for(let j=i+1;j<points.length;j++){const q=points[j],dd=Math.hypot(p.x-q.x,p.y-q.y);if(dd<112){ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.strokeStyle="rgba(116,193,208,"+((1-dd/112)*.095)+")";ctx.lineWidth=.7;ctx.stroke();}}
  }
  if(mouse.x>-1000){const g=ctx.createRadialGradient(mouse.x,mouse.y,0,mouse.x,mouse.y,170);g.addColorStop(0,"rgba(91,215,193,.055)");g.addColorStop(1,"rgba(91,215,193,0)");ctx.fillStyle=g;ctx.fillRect(mouse.x-170,mouse.y-170,340,340);}
  raf=requestAnimationFrame(draw);
 };
 const start=()=>{if(!raf&&!document.hidden)raf=requestAnimationFrame(draw);};const stop=()=>{if(raf)cancelAnimationFrame(raf);raf=0;};
 resize();start();addEventListener("resize",resize,{passive:true});addEventListener("pointermove",e=>{mouse.x=e.clientX;mouse.y=e.clientY;},{passive:true});
 document.addEventListener("visibilitychange",()=>document.hidden?stop():start());
 window.addEventListener("pagehide",stop,{once:true});
})();