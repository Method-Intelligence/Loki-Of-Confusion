// Motion blur is sampled at simulation time so a low frame rate still records
// deflections. The live steel balls and their shadows are rendered separately.
import { table } from './table.js';

const duration2 = 0.18, duration3 = 0.36; // seconds of exposure
const tints = ['#55faff', '#ff60c8', '#d0ff52'];
function brush(color) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 64;
  const c = tile.getContext('2d');
  const glow = c.createRadialGradient(32,32,0,32,32,32);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(.2, '#ffffffde');
  glow.addColorStop(.48, color+'b0');
  glow.addColorStop(.72, color+'56');
  glow.addColorStop(1, color+'00');
  c.fillStyle = glow;
  c.fillRect(0,0,64,64);
  return tile;
}
export function createTrails(game) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const stamps=tints.map(brush), paths=[];
  let dt = 0, capacity = 0;
  function sample(seconds) {
    while(paths.length<game.balls.length){
      const i=paths.length;
      paths.push({ball:game.balls[i], stamp:stamps[i%stamps.length], points:[], count:0, head:0});
    }
    if (dt !== seconds || paths[paths.length-1].points.length!==capacity) {
      dt = seconds;
      capacity = Math.ceil(duration3 / dt)+1;
      for (const p of paths) {
        if(p.points.length===capacity)continue;
        p.points = Array.from({length:capacity},()=>({x:0,y:0}));
        p.count = p.head = 0;
      }
    }
    let active = 0;
    for (const p of paths) if (p.ball.state==='playing') active++;
    const enabled = active >= 2 && !reduced.matches;
    for (const p of paths) {
      if (p.launchId!==p.ball.launchId) {p.launchId=p.ball.launchId;p.count=0;}
      if (!enabled || p.ball.state !== 'playing') {p.count = 0;continue;}
      const point = p.points[p.head];
      point.x = p.ball.x; point.y = p.ball.y;
      p.head = (p.head+1)%capacity;
      if (p.count < capacity) p.count++;
    }
  }
  function visible() {
    return !reduced.matches && (game.phase==='playing' || game.phase==='paused') && game.inPlay>=2 && paths.some(p=>p.count>1);
  }
  function paint(c) {
    const duration = game.inPlay>=3 ? duration3 : duration2;
    c.save();
    for (const p of paths) {
      if (p.ball.state !== 'playing') continue;
      // Scale opacity by distance travelled to avoid a bright pool at low speeds.
      const oldest = Math.min(p.count-1, Math.floor(duration/dt));
      for (let age=oldest; age>=1; age--) {
        const i=(p.head-1-age+capacity)%capacity;
        const a=p.points[i], b=p.points[(i+1)%capacity];
        const distance=Math.hypot(a.x-b.x,a.y-b.y);
        const fade=1-age*dt/duration;
        const r=table.ballRadius*(.84+.8*fade);
        c.globalAlpha=Math.min(.44,distance*.60)*fade;
        c.drawImage(p.stamp,a.x-r,a.y-r,2*r,2*r);
      }
    }
    c.restore();
  }
  return {sample,visible,paint};
}
