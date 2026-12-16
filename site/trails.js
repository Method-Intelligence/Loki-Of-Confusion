import { retainPixels } from './art-recovery.js';
// Fire follows simulation samples, including corners between display frames.
import { table } from './table.js';
const duration2=.18, duration3=.36;
function makeGlow(){
  const tile=document.createElement('canvas');tile.width=tile.height=64;
  const c=tile.getContext('2d'),g=c.createRadialGradient(32,32,0,32,32,32);
  for(const [stop,color] of [[0,'#ffffb9'],[.28,'#ffb415ef'],[.5,'#ff5008a8'],[.76,'#ff240842'],[1,'#ff160000']])g.addColorStop(stop,color);
  c.fillStyle=g;c.fillRect(0,0,64,64);retainPixels(tile);return tile;
}
export function createTrails(game){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const glow=makeGlow(), paths=[], sparks=Array.from({length:128},()=>({life:0}));
  let time=0,dt=0,capacity=0,cursor=0,active=0;
  function clear(){
    for(const p of paths)p.count=0;
    for(const s of sparks)s.life=0;
    active=0;
  }
  reduced.addEventListener?.('change',clear);
  function impact(x,y,nx,ny,impulse,pair){
    if(reduced.matches||game.phase!=='playing'||game.inPlay<2)return;
    const heat=Math.min(1,impulse/135), count=4+Math.round(heat*7);
    const normal=Math.atan2(ny,nx);
    for(let i=0;i<count;i++){
      const s=sparks[cursor];cursor=(cursor+1)%sparks.length;
      // Balls shed sparks sideways from the seam. A wall fans them back onto the table.
      const a=normal+(pair?(i%2?1:-1)*Math.PI/2+(Math.random()-.5)*1.3:((i+Math.random())/count-.5)*2.96);
      const speed=(36+heat*60)*(.48+Math.random()*.84);
      s.x=x;s.y=y;s.vx=Math.cos(a)*speed;s.vy=Math.sin(a)*speed-5;
      s.life=s.span=.115+Math.random()*.095+heat*.045;
      s.size=.44+Math.random()*.44;
    }
  }
  game.onImpact=impact;
  function sample(seconds){
    let count=0;for(const b of game.balls)if(b.state==='playing')count++;
    if(count<2||reduced.matches){if(active)clear();return;}
    active=count;time+=seconds;
    if(dt!==seconds){dt=seconds;capacity=Math.ceil(duration3/dt)+2;paths.length=0;}
    for(let i=0;i<game.balls.length;i++){
      const b=game.balls[i];
      const p=paths[i]??={ball:b,head:0,count:0,points:Array.from({length:capacity},()=>({x:0,y:0}))};
      if(b.state!=='playing'){p.count=0;continue;}
      if(b.launchId!==p.launchId){p.count=0;p.launchId=b.launchId;}
      const q=p.points[p.head];q.x=b.x;q.y=b.y;
      p.head=(p.head+1)%capacity;p.count=Math.min(p.count+1,capacity);
    }
    for(const s of sparks)if(s.life>0){
      s.life-=dt;s.x+=s.vx*dt;s.y+=s.vy*dt;
      s.vx*=1-2*dt;s.vy=s.vy*(1-2*dt)+58*dt;
    }
  }
  function visible(){return active>=2&&!reduced.matches&&(game.phase==='playing'||game.phase==='paused')&&game.inPlay>=2;}
  // Shape the sampled path into flickering tapered tongues. At low speeds
  // the flame rises from the ball instead of bunching into a stationary dot.
  const strip=Array.from({length:48},()=>({}));
  function plume(c,p,duration){
    const b=p.ball,phase=time*19+b.id*4.73, R=table.ballRadius;
    const last=Math.min(p.count-1,Math.floor(duration/dt));
    const steps=Math.min(47,Math.ceil(last/2));
    const head=p.head+capacity-1;
    for(let j=0;j<=steps;j++){
      const age=steps?Math.round(j*last/steps):0,t=age*dt/duration;
      const q=p.points[(head-age)%capacity],v=p.points[(head-Math.max(0,age-2))%capacity];
      const w=p.points[(head-Math.min(last,age+2))%capacity];
      const dx=w.x-v.x,dy=w.y-v.y,slow=Math.max(0,1-Math.hypot(dx,dy)/.85);
      const up=dy-.9*slow,len=Math.hypot(dx,up)||1;
      const s=strip[j],wave=phase-14*t+Math.sin(phase*.56-t*7);
      const curl=(Math.sin(wave)+.51*Math.sin(2.4*wave+phase*.65))*t*2.1;
      s.t=t;s.nx=-up/len;s.ny=dx/len;
      s.x=q.x+curl*s.nx;s.y=q.y+curl*s.ny-(2.5+7*slow)*t*t;
      s.r=R*(1+.19*Math.sin(wave*1.36)+.1*Math.cos(phase+28*t));
      if(j%4===0){const h=R*(3.8-2*t);c.globalAlpha=.48*(1-t);c.drawImage(glow,s.x-h,s.y-h,h*2,h*2);}
    }
    function tongue(limit,width,fork,color,opacity){
      let end=steps;while(end>0&&strip[end].t>limit)end--;
      if(end<1)return;
      c.globalAlpha=opacity;c.fillStyle=color;c.beginPath();
      for(const side of [-1,1])for(let k=0;k<=end;k++){
        const s=strip[side<0?k:end-k],u=s.t/limit;
        const offset=fork*(Math.sin(u*2.65)+.2*Math.cos(phase-13*u)*u);
        const extent=width*(1-u)*(.92+.56*Math.sin(u*Math.PI));
        const n=(offset+side*extent)*s.r;
        c.lineTo(s.x+s.nx*n,s.y+s.ny*n);
      }
      c.closePath();c.fill();
    }
    tongue(1,1.32,0,'#e52309',.89);
    tongue(.62+.14*Math.sin(phase),.65,1.52,'#ff6708',.98);
    tongue(.70+.12*Math.cos(phase*.84),.62,-1.34,'#ff5800',.97);
    tongue(.93,1.03,0,'#ff8400',1);
    tongue(.71+.09*Math.cos(phase),.8,.08,'#ffdc26',1);
    tongue(.48+.066*Math.sin(phase),.56,-.05,'#fffeb9',1);
    // Keep the rim lit even when the ball is barely moving.
    const radius=R*(3.26+.16*Math.cos(phase));
    c.globalAlpha=.86;c.drawImage(glow,b.x-radius,b.y-radius,2*radius,2*radius);
    c.globalAlpha=.94;c.fillStyle='#ff6306';
    c.beginPath();c.arc(b.x,b.y,R+.48,0,Math.PI*2);c.fill();
    for(let i=0;i<5;i++){
      const u=(time*(2.4+i*.19)+i*.38+b.id*.33)%1;
      const s=strip[Math.floor(steps*u)];
      const off=(i%2?-1:1)*(2.4+u*2.7)*(.85+.25*Math.sin(phase+i));
      c.globalAlpha=1-u*u;c.fillStyle=i%2?'#ffad15':'#fff589';
      c.beginPath();c.arc(s.x+s.nx*off,s.y+s.ny*off-u*u*3,.58-.34*u,0,Math.PI*2);c.fill();
    }
  }
  function paint(c){
    c.save();c.lineCap='round';
    const duration=active>=3?duration3:duration2;
    for(const p of paths)if(p.count&&p.ball.state==='playing'&&p.launchId===p.ball.launchId)plume(c,p,duration);
    for(const s of sparks)if(s.life>0){
      const f=s.life/s.span,tail=Math.min(.041,s.span-s.life)*(.45+f*.7);
      c.beginPath();c.moveTo(s.x-s.vx*tail,s.y-s.vy*tail);c.lineTo(s.x,s.y);
      c.globalAlpha=f*.78;c.lineWidth=s.size*2.65;c.strokeStyle='#ff4800';c.stroke();
      c.globalAlpha=Math.min(1,2.6*f);c.lineWidth=s.size;c.strokeStyle=f>.62?'#fffee1':f>.28?'#ffdd39':'#ff8c0d';c.stroke();
    }
    c.restore();
  }
  return {sample,visible,paint};
}
