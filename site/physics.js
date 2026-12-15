import { table } from './table.js';
const stepTime = 1 / 240;
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

// The simulation has no dependency on Three.js or the page. Both views read this same state.
export function createGame(notify) {
  function newBall(index) {
    return {id:index+1, state:'ready', x:table.width-8, y:137, vx:0, vy:0,
      laneLocked:false, lastHits:new Map()};
  }
  const balls = Array.from({length:table.balls}, (_, i) => newBall(i));
  const originals=table.flippers.map(f=>({...f, active:true, angle:.38, speed:0, down:false}));
  // Share the drive itself so moving a pivot can never change its input or timing.
  const extras=originals.map(driver=>{
    const side=driver.side;
    const saved=table.extraFlippers?.find(f=>f.side===side);
    return {side, active:!!saved, x:saved?.x ?? (side===1?23:103), y:saved?.y ?? (side===1?57:103),
      get down(){return driver.down;}, get angle(){return driver.angle;}, get speed(){return driver.speed;}};
  });
  const flippers=[...originals,...extras];
  // Allocate editable slots once so each handle, mesh and collider has a stable identity.
  function slots(initial, extras, baseCount) {
    const capacity=Math.max(initial.length,baseCount+extras.length);
    return Array.from({length:capacity},(_,i)=>({
      ...(initial[i] || extras[Math.max(0,i-baseCount)]), active:i<initial.length, flash:0
    }));
  }
  const bumpers=slots(table.bumpers,[
    {x:41,y:58,radius:7,points:100}, {x:102,y:56,radius:7,points:100}
  ],3);
  const deflectors=slots(table.deflectors,[
    {x:52,y:91,dx:4,dy:5}, {x:84,y:91,dx:4,dy:-5},
    {x:18,y:27,dx:4,dy:5}, {x:115,y:25,dx:4,dy:-5}
  ],2);
  // A level adds speed along the contact normal. Level 2 keeps the original bumper kick.
  const kickByPower=[0,11,22,36];
  for(const piece of [...bumpers,...deflectors]) {
    const bumper=piece.dx===undefined;
    if(!Number.isInteger(piece.power)||piece.power<(bumper?1:0)||piece.power>3)piece.power=bumper?2:1;
  }
  const laneBank = {...table.laneBank, labels:['A','B','C'], lit:[false,false,false]};
  // Ready balls are spendable. At nine, commit exactly that batch to the shooter.
  const salvo = [];
  const shotPowers = [100, 78, 94, 70, 99, 82, 92, 75, 100];
  const interval = 0.125;
  let nextShot = 0, serial = 0;
  // A 'ready' table can be between balls. Only game over releases this lock.
  let gravityPercent=100, gravityLocked=false;
  const game = {laneBank, balls, flippers, extras, bumpers, deflectors, onImpact:null, phase:'ready', score:0, launch, advance, pause,
    get gravityPercent() { return gravityPercent; },
    get gravityLocked() { return gravityLocked; },
    setGravity(percent) {
      if (gravityLocked || (game.phase!=='ready' && game.phase!=='over')) return;
      if (Number.isInteger(percent) && percent>=50 && percent<=150 && percent%5===0) gravityPercent=percent;
    },
    get nextBall() { return salvo[0] || balls.find(b => b.state === 'ready'); },
    get reserve() { return balls.reduce((n,b)=>n + (b.state==='ready' ? 1 : 0),0); },
    get queued() { return salvo.length; },
    get inPlay() { return balls.filter(b => b.state === 'playing').length; }
  };
  let remainder = 0;
  let clock = 0;
  function commitNine() {
    if (game.reserve < 9) return;
    if (!salvo.length) nextShot = clock + interval;
    for (const b of balls) {
      if (b.state==='ready') { b.state='queued'; salvo.push(b); }
    }
  }
  function awardBall() {
    // Reuse drained bodies, growing the pool only while all slots are occupied.
    const i = balls.findIndex(b=>b.state==='out');
    if (i<0) balls.push(newBall(balls.length));
    else Object.assign(balls[i], newBall(i));
    commitNine();
  }
  function launch(power = 60) {
    if (game.phase === 'paused' || game.phase === 'editing' || salvo.length) return;
    if (game.phase === 'over') {
      balls.forEach((b,i) => {
        Object.assign(b,newBall(i));
        if (i>=table.balls) b.state='out';
      });
      nextShot=0;
      game.score=0; laneBank.lit.fill(false); remainder=0;
    }
    if (game.nextBall) shoot(game.nextBall,power,false);
  }
  function shoot(b,power,automatic) {
    gravityLocked=true;
    b.launchId=++serial;
    // Even two presses in the same physics tick must launch distinct spheres.
    const spacing=2*table.ballRadius+.05;
    while (balls.some(other => other.state==='playing' && Math.hypot(b.x-other.x,b.y-other.y)<spacing)) b.y-=spacing;
    const fraction=clamp(power,0,100)/100;
    const base=table.softLaunchSpeed ?? table.launchSpeed*.8;
    // Cover the extra climb to the top bend on heavy settings, keeping the hard shot fixed.
    const extraGravity=table.gravity*Math.max(0,gravityPercent-100)/100;
    const soft=Math.min(table.launchSpeed,Math.sqrt(base*base+2*extraGravity*120));
    b.vy=-(soft+(table.launchSpeed-soft)*fraction);
    b.vx=0; b.state='playing'; game.phase='playing';
    const status = game.inPlay>1 ? 'Multiball! '+game.inPlay+' balls in play.' : 'Ball in play.';
    notify(automatic ? 'Chaos! '+status : status, 'launch');
  }
  function pause() {
    if (game.phase==='playing') { game.phase='paused'; notify('Paused. Resume when ready.'); }
    else if (game.phase==='paused') { game.phase='playing'; notify('Back in play.'); }
  }
  function drain(ball) {
    ball.state='out';
    const count=game.inPlay;
    if (!count && salvo.length) {notify('Chaos! Next shot incoming.','drain');return;}
    if (count) {notify('Ball drained. '+count+(count===1?' ball remains.':' balls remain.'),'drain');return;}
    laneBank.lit.fill(false);
    game.phase=game.nextBall?'ready':'over';
    if (game.phase==='over') gravityLocked=false;
    notify(game.phase==='over' ? 'Game over. Final score '+game.score+'. Play again for a fresh table.' : 'Ball drained. Next ball ready.', 'drain');
  }
  function returnToLauncher(ball) {
    ball.state='ready'; ball.laneLocked=false;ball.lastHits.clear();
    Object.assign(ball,{x:table.width-8,y:137,vx:0,vy:0});
    commitNine();
    game.phase=(game.inPlay||salvo.length)?'playing':'ready';
    notify(salvo.length?'Chaos! Automatic launch.':'Ball back in the launch lane. Ready to fire again.');
  }
  function registerHit(ball, piece, cooldown) {
    if (clock < (ball.lastHits.get(piece) ?? 0)) return false;
    ball.lastHits.set(piece,clock+cooldown);return true;
  }
  // Push out of a circle and reflect only the inward relative velocity.
  function contact(ball,x,y,radius,bounce,surfaceX=0,surfaceY=0,kick=0) {
    const dx=ball.x-x, dy=ball.y-y, d=Math.hypot(dx,dy), total=radius+table.ballRadius;
    if (d>=total) return false;
    const nx=d>0.0001?dx/d:0, ny=d>0.0001?dy/d:-1;
    ball.x=x+nx*(total+0.002); ball.y=y+ny*(total+0.002);
    const inward=(ball.vx-surfaceX)*nx+(ball.vy-surfaceY)*ny;
    if (inward>=0) return false;
    const impulse=-(1+bounce)*inward+kick;
    ball.vx+=impulse*nx; ball.vy+=impulse*ny;
    // Only bounce impulses produce sparks. Ignore resting contact and sliding.
    if(impulse>7)game.onImpact?.(ball.x-nx*table.ballRadius,ball.y-ny*table.ballRadius,nx,ny,impulse,false);
    return true;
  }
  function segment(ball,ax,ay,bx,by,radius,flipper,kick=0) {
    const dx=bx-ax, dy=by-ay;
    const u=clamp(((ball.x-ax)*dx+(ball.y-ay)*dy)/(dx*dx+dy*dy),0,1);
    const armX=u*dx, armY=u*dy;
    const omega=flipper?flipper.side*flipper.speed:0;
    return contact(ball,ax+armX,ay+armY,radius,flipper?0.66:0.82,-armY*omega,armX*omega,kick);
  }
  function crossRolloverBank(ball,oldX,oldY) {
    const bank=laneBank;
    const left=bank.x-bank.labels.length*bank.spacing/2;
    const right=left+bank.labels.length*bank.spacing;
    for(let i=0;i<=bank.labels.length;i++) {
      const x=left+i*bank.spacing;
      segment(ball,x,bank.y-bank.halfLength,x,bank.y+bank.halfLength,.85,null);
    }
    if(Math.abs(ball.y-bank.y)>bank.halfLength+table.ballRadius+1 || ball.x<left-table.ballRadius || ball.x>right+table.ballRadius) ball.laneLocked=false;
    if(ball.laneLocked || (oldY<bank.y)===(ball.y<bank.y)) return;
    const fraction=(bank.y-oldY)/(ball.y-oldY);
    const crossX=oldX+(ball.x-oldX)*fraction;
    const i=Math.floor((crossX-left)/bank.spacing);
    if(i<0 || i>=bank.labels.length) return;
    const offset=crossX-left-i*bank.spacing;
    if(Math.min(offset,bank.spacing-offset)<table.ballRadius+.8) return;
    ball.laneLocked=true;
    const firstVisit = !bank.lit[i];
    bank.lit[i] = true;
    const stage = bank.lit.filter(Boolean).length;
    const complete = firstVisit && stage === bank.labels.length;
    game.score += bank.points + (complete ? bank.bonus : 0);
    if (complete) { bank.lit.fill(false); awardBall(); }
    const message = 'Lane '+bank.labels[i]+' +'+bank.points+'.';
    notify(message + (complete ? ' A-B-C! +'+bank.bonus+' and an extra ball!'+(salvo.length?' CHAOS!':'') : ''),
      firstVisit ? 'lane' : null, stage, i);
  }
  function step(dt) {
    for (const f of originals) {
      const target=f.down?-0.6:0.38;
      const delta=clamp(target-f.angle,-table.flipperKick/11*dt,6*dt);
      f.speed=delta/dt; f.angle+=delta;
    }
    for (const b of bumpers) b.flash=Math.max(0,b.flash-dt);
    for (const d of deflectors) d.flash=Math.max(0,d.flash-dt);
    if (game.phase!=='playing') return;
    clock+=dt;
    // Use simulation time so neither pause nor layout editing spends a shot.
    if (salvo.length && clock+1e-9>=nextShot) {
      const power=shotPowers[(9-(salvo.length%9))%9];
      nextShot+=interval;
      shoot(salvo.shift(),power,true);
    }
    for (const ball of balls) if (ball.state==='playing') moveBall(ball,dt);
    for (let i=0;i<balls.length;i++) {
      if (balls[i].state!=='playing') continue;
      for (let j=i+1;j<balls.length;j++) if (balls[j].state==='playing') collideBalls(balls[i],balls[j]);
    }
  }
  function collideBalls(a,b) {
    // The plunger guides each launch independently until it clears the shooter lane.
    const laneExit=table.width-16;
    if (a.x>=laneExit || b.x>=laneExit) return;
    const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
    const diameter=2*table.ballRadius;
    if (d>=diameter) return;
    const nx=d?dx/d:0,ny=d?dy/d:1,push=(diameter-d+.002)/2;
    a.x-=nx*push;a.y-=ny*push;b.x+=nx*push;b.y+=ny*push;
    const closing=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
    if (closing<=0) return;
    const impulse=.96*closing;
    a.vx-=nx*impulse;a.vy-=ny*impulse;b.vx+=nx*impulse;b.vy+=ny*impulse;
    if(impulse>7)game.onImpact?.((a.x+b.x)/2,(a.y+b.y)/2,nx,ny,impulse,true);
  }
  function moveBall(ball,dt) {
    const oldX=ball.x, oldY=ball.y;
    ball.vy+=(table.gravity*gravityPercent/100)*dt;
    ball.x+=ball.vx*dt; ball.y+=ball.vy*dt;
    for (const rail of table.rails) segment(ball,...rail,0.85,null);
    crossRolloverBank(ball,oldX,oldY);
    for (const d of deflectors) {
      if(!d.active)continue;
      const live=d.power>0 && clock>=(ball.lastHits.get(d)??0);
      const hit=segment(ball,d.x-d.dx,d.y-d.dy,d.x+d.dx,d.y+d.dy,1.35,null,live?kickByPower[d.power]:0);
      if (hit && live && registerHit(ball,d,.18)) {
        d.flash=.18;
        notify('Deflector rebound.', 'deflector');
      }
    }
    for (const b of bumpers) {
      if(!b.active)continue;
      const live=clock>=(ball.lastHits.get(b)??0);
      if (contact(ball,b.x,b.y,b.radius,.86,0,0,live?kickByPower[b.power]:0) && registerHit(ball,b,.16)) {
        game.score+=b.points; b.flash=0.16; notify('Bumper hit! +'+b.points+' points.', 'bumper');
      }
    }
    for (const f of flippers) if(f.active) segment(ball,f.x,f.y,f.x+f.side*table.flipperLength*Math.cos(f.angle),f.y+table.flipperLength*Math.sin(f.angle),table.flipperRadius,f);
    const speed=Math.hypot(ball.vx,ball.vy);
    if (speed>155) {ball.vx*=155/speed; ball.vy*=155/speed;}
    if (ball.y>154) drain(ball);
    else if (ball.x>table.width-12 && ball.y>139 && ball.vy>0) returnToLauncher(ball);
  }
  function advance(elapsed, sampleMotion) {
    if (game.phase==='paused' || game.phase==='editing') {
      for (const b of bumpers) b.flash=0;
      for (const d of deflectors) d.flash=0;
      return;
    }
    remainder+=Math.min(elapsed,0.06);
    while (remainder>=stepTime) {
      const moving = game.phase==='playing';
      step(stepTime);
      if(moving && sampleMotion) sampleMotion(stepTime);
      remainder-=stepTime;
    }
  }
  return game;
}
