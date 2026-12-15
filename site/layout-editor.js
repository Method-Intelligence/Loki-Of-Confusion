import { table } from './table.js';

// Both the collision engine and the renderer use these same live objects.
export function createLayoutEditor(host, game, view, releaseFlippers, syncControls) {
  const el = id => document.getElementById(id);
  const toggle = el('edit-table');
  const source = el('layout-source');
  const status = el('piece-position');
  const angle = el('deflector-angle');
  const powerPanel=el('piece-power');
  const levels=[...powerPanel.querySelectorAll('[data-power]')];
  const strength=['Passive rail','Light kick','Medium kick','Strong kick'];
  const pieces = [
    ...game.bumpers.map((body,i) => ({body,bumper:true,label:'Bumper '+(i+1),tag:'B'+(i+1),radius:body.radius,z:3.4})),
    ...game.deflectors.map((body,i) => ({body,bar:true,label:'Deflector '+(i+1),tag:'D'+(i+1),originalDx:body.dx,originalDy:body.dy,radius:Math.hypot(body.dx,body.dy)+1.35,z:1.5})),
    {body:game.laneBank,label:'Rollover bank',tag:'ABC',radius:game.laneBank.halfLength+.85,z:1},
    ...game.extras.map((body,i)=>({body,pivot:true,label:'Extra '+(i?'right':'left')+' flipper',
      tag:i?'R':'L',control:el(i?'extra-right':'extra-left'),radius:table.flipperRadius,z:4.2}))
  ];
  const positions = () => pieces.map(({body}) => ({x:body.x,y:body.y,active:body.active!==false,
    ...(body.power===undefined ? {} : {power:body.power}),
    ...(body.dx===undefined ? {} : {tilt:body.tilt ?? 'original'})}));
  const original = positions();
  const legacyKey = 'midom.pinball.layout.v1:'+JSON.stringify([table.layoutId ?? table.name,table.bumpers,table.deflectors,table.rails]);
  const previousKey = legacyKey+':'+JSON.stringify(table.laneBank);
  const oldSlotKey='slots-v2:'+previousKey;
  const storageKey='slots-v3:'+previousKey+':'+JSON.stringify(table.extraFlippers);
  let selected=0, before, priorPhase, priorMessage, drag;
  const handles=[];
  function barVector(piece, tilt='original') {
    const {originalDx,originalDy}=piece;
    const length=Math.hypot(originalDx,originalDy);
    let dx=originalDx, dy=originalDy;
    if(tilt==='vertical'){dx=0;dy=length;}
    if(tilt==='left' || tilt==='right'){
      dx=Math.abs(originalDx);dy=Math.abs(originalDy);
      if(!dx || !dy){dx=length*4/Math.hypot(4,5);dy=length*5/Math.hypot(4,5);}
      if(tilt==='right')dy=-dy;
    }
    return {dx,dy,tilt};
  }
  function setTilt(piece,tilt){
    Object.assign(piece.body,barVector(piece,tilt));
  }
  function placeAll(layout) {
    layout.forEach((p,i)=>{
      const piece=pieces[i];Object.assign(piece.body,{x:p.x,y:p.y,active:p.active!==false});
      if(!piece.pivot && piece.body!==game.laneBank){
        const min=piece.originalDx===undefined?1:0;
        piece.body.power=Number.isInteger(p.power)&&p.power>=min&&p.power<=3?p.power:original[i].power;
        piece.body.flash=0;
      }
      if(piece.originalDx!==undefined)setTilt(piece,p.tilt);
    });
  }
  function distanceToRail(p,[ax,ay,bx,by]) {
    const dx=bx-ax,dy=by-ay;
    const u=Math.min(1,Math.max(0,((p.x-ax)*dx+(p.y-ay)*dy)/(dx*dx+dy*dy || 1)));
    return Math.hypot(p.x-ax-u*dx,p.y-ay-u*dy);
  }
  // Test each divider separately so the long bank can sit close to the top arch.
  function centers(i,p) {
    const b=game.laneBank;
    if(pieces[i].body!==b)return [p];
    return Array.from({length:b.labels.length+1},(_,j)=>({x:p.x+(j-b.labels.length/2)*b.spacing,y:p.y}));
  }
  // Closest point on the full swept flipper, including the raised tip.
  function flipperClearance(p,f) {
    const x=(p.x-f.x)*f.side,y=p.y-f.y;
    const angle=Math.min(.38,Math.max(-.6,Math.atan2(y,x)));
    return distanceToRail({x,y},[0,0,table.flipperLength*Math.cos(angle),table.flipperLength*Math.sin(angle)]);
  }
  // Sample the two arms and tip arc at intervals under two units. The extra
  // .15 margin covers the gap between samples at the required ball clearance.
  const outline=[];
  for(let n=0;n<=10;n++){
    const length=table.flipperLength*n/10;
    for(const a of [-.6,.38])outline.push([length*Math.cos(a),length*Math.sin(a)]);
    const a=-.6+.98*n/10;
    outline.push([table.flipperLength*Math.cos(a),table.flipperLength*Math.sin(a)]);
  }
  // The left wall and the inside of the shooter lane are the playable edges.
  // A hinge can sit directly beside either rail, but its whole swing must fit.
  const railRadius=.85, inset=table.flipperRadius+railRadius;
  const leftEdge=Math.ceil(3+inset), rightEdge=Math.floor(table.width-13-inset);
  function pivotRange(side){
    return [leftEdge+(side<0?table.flipperLength:0),rightEdge-(side>0?table.flipperLength:0)];
  }
  function fitsPivot(i,p,layout){
    const f={x:p.x,y:p.y,side:pieces[i].body.side};
    const r=table.flipperRadius, gap=2*table.ballRadius, reach=r+gap;
    const [lo,hi]=pivotRange(f.side);
    if(p.x<lo||p.x>hi||
        p.y-table.flipperLength*Math.sin(.6)-r<6||p.y+table.flipperLength*Math.sin(.38)+r>132)return false;
    if((priorPhase==='playing'||priorPhase==='paused')&&game.balls.some(b=>b.state==='playing' && flipperClearance(b,f)<r+table.ballRadius+1))return false;
    const others=[...table.flippers];
    for(let j=0;j<layout.length;j++){
      if(j===i||!layout[j].active)continue;
      if(pieces[j].pivot)others.push({...layout[j],side:pieces[j].body.side});
      else if(centers(j,layout[j]).some(q=>flipperClearance(q,f)<reach+pieces[j].radius))return false;
    }
    const nearby=table.rails.filter(rail=>distanceToRail(f,rail)<table.flipperLength+reach+1);
    return outline.every(([dx,dy])=>{
      const q={x:f.x+dx*f.side,y:f.y+dy};
      // No ball passage is needed behind a fixed pin. Gradually restore
      // the full ball gap toward the moving tip, including on sloped returns.
      const clearance=r+railRadius+Math.min(gap+.15,.35*Math.hypot(dx,dy));
      return nearby.every(rail=>distanceToRail(q,rail)>=clearance)&&others.every(o=>flipperClearance(q,o)>=reach+r+.15);
    });
  }
  // The cap can sit beside the wall, including the joint with the angled
  // return. Keep the ball passage along the top arch and into the chute.
  // Use the same end caps as the physics engine. A vertical bar has no
  // horizontal arm, while an angled one needs space for its outer tip.
  const barRadius=1.35;
  function railRange(piece){
    const halfWidth=piece.bumper?piece.radius:Math.abs(piece.body.dx)+barRadius;
    return [Math.ceil(3+railRadius+halfWidth),Math.floor(table.width-13-railRadius-halfWidth)];
  }
  function clearBar(p,piece,gap){
    // Saved positions may have a different angle from the current preview.
    const {dx,dy}=p.tilt===undefined?piece.body:barVector(piece,p.tilt);
    const a={x:p.x-dx,y:p.y-dy},b={x:p.x+dx,y:p.y+dy};
    if(Math.min(a.x,b.x)-barRadius<3+railRadius||Math.max(a.x,b.x)+barRadius>table.width-13-railRadius)return false;
    const axis=[a.x,a.y,b.x,b.y];
    for(const rail of table.rails){
      const [x,y,X,Y]=rail;
      const side=x===X||Math.min(x,X)===3;
      const clearance=barRadius+railRadius+(side?0:gap);
      if(distanceToRail(p,rail)>=piece.radius+railRadius+(side?0:gap))continue;
      if(distanceToRail(a,rail)<clearance||distanceToRail(b,rail)<clearance||
         distanceToRail({x,y},axis)<clearance||distanceToRail({x:X,y:Y},axis)<clearance)return false;
      // Crossing segments can have all four endpoints clear.
      const s=(X-x)*(a.y-y)-(Y-y)*(a.x-x), t=(X-x)*(b.y-y)-(Y-y)*(b.x-x);
      const u=dx*(y-a.y)-dy*(x-a.x), v=dx*(Y-a.y)-dy*(X-a.x);
      if(s*t<0&&u*v<0)return false;
    }
    return true;
  }

  function clearOfRails(center,r,bumper,gap){
    return table.rails.every(rail=>{
      const [x1,y1,x2,y2]=rail;
      const sideMount=bumper && (x1===x2 || Math.min(x1,x2)===3 || Math.min(y1,y2)>=103);
      return distanceToRail(center,rail)>=r+railRadius+(sideMount?0:gap);
    });
  }
  const deflectorBottom=Math.min(...table.flippers.map(f=>f.y))-2*table.ballRadius;
  function fits(i,p,layout) {
    if(p?.active===false)return true;
    const r=pieces[i].radius,gap=2*table.ballRadius;
    if(!Number.isFinite(p?.x)||!Number.isFinite(p?.y))return false;
    if(pieces[i].pivot)return fitsPivot(i,p,layout);
    const isBar=pieces[i].bar;
    if(isBar&&!clearBar(p,pieces[i],gap))return false;
    const bumper=pieces[i].bumper, bottom=isBar?deflectorBottom:104;
    const right=bumper?table.width-13-railRadius:table.width-16;
    return centers(i,p).every(center=>{
      if(!isBar&&(center.x-r<4||center.x+r>right))return false;
      if(center.y-r<6||center.y+r>bottom)return false;
      if(isBar && table.flippers.some(f=>flipperClearance(center,f)<r+table.flipperRadius+gap))return false;
      if(!isBar&&!clearOfRails(center,r,bumper,gap))return false;
      if((priorPhase==='playing'||priorPhase==='paused')&&game.balls.some(b=>b.state==='playing' && Math.hypot(center.x-b.x,center.y-b.y)<r+table.ballRadius+1))return false;
      return layout.every((other,j)=>{
        if(i===j||other.active===false)return true;
        if(pieces[j].pivot)return flipperClearance(center,{...other,side:pieces[j].body.side})>=r+table.flipperRadius+gap;
        return centers(j,other).every(q=>Math.hypot(center.x-q.x,center.y-q.y)>=r+pieces[j].radius+gap);
      });
    });
  }
  function migratePositions(old, shift) {
    const active=original.filter(p=>p.active);
    if(!Array.isArray(old)||(old.length!==active.length&&old.length!==active.length-1))return null;
    let index=0;
    return original.map(p=>{
      if(!p.active)return {...p};
      const entry=old[index++];
      return entry?{x:entry.x+shift,y:entry.y,active:true}:{...p};
    });
  }
  // Older layouts were centered on boards 120 or 100 units wide. Translate
  // the whole assembly, including optional pivots, without scaling its parts.
  function fromPriorBoard(){
    if(table.width!==144||table.bumpers.length!==3||table.deflectors.length!==2||table.extraFlippers?.length)return null;
    const id=table.layoutId ?? table.name;
    const prefix='midom.pinball.layout.v1:';
    const bumpers=table.bumpers.map(b=>({...b,x:b.x-12}));
    const deflectors=table.deflectors.map(d=>({...d,x:d.x-12}));
    const bank={...table.laneBank,x:table.laneBank.x-12};
    const rails=[[3,24,13,8],[13,8,25,4],[25,4,92,4],
      [92,4,98.5,5.2],[98.5,5.2,104.5,8.6],[104.5,8.6,109.7,14],
      [109.7,14,113.7,21],[113.7,21,116.1,29.2],[116.1,29.2,117,38],
      [3,24,3,113],[3,113,35,133],[117,38,117,146],[117,146,107,146],[107,146,107,35],[107,112,79,133]];
    const diagonal=[...rails.slice(0,3),[92,4,117,24],...rails.slice(9)];
    diagonal[6]=[117,24,117,146];
    const short=arch=>[[3,24,13,8],[13,8,25,4],[25,4,arch,4],[arch,4,117,24],
      [3,24,3,99],[3,99,35,119],[117,24,117,146],[117,146,107,146],[107,146,107,35],[107,98,79,119]];
    for(const old of [rails,diagonal,short(92),short(94)]){
      const key=prefix+JSON.stringify([id,bumpers,deflectors,old]);
      const full=key+':'+JSON.stringify(bank);
      const slots=JSON.parse(localStorage.getItem('slots-v3:'+full+':[]')||localStorage.getItem('slots-v2:'+full));
      if(Array.isArray(slots))return slots.map(p=>({...p,x:p.x+12}));
      const earlier=migratePositions(JSON.parse(localStorage.getItem(full)||localStorage.getItem(key)),12);
      if(earlier)return earlier;
    }
    const narrow=prefix+JSON.stringify([id,[{x:30,y:38,radius:7,points:100},{x:63,y:40,radius:7,points:100},{x:47,y:63,radius:8,points:200}],
      [{x:18,y:77,dx:4,dy:5},{x:72,y:77,dx:4,dy:-5}],[[3,24,13,8],[13,8,25,4],[25,4,74,4],[74,4,97,24],[3,24,3,99],[3,99,25,119],[97,24,97,146],[97,146,87,146],[87,146,87,35],[87,98,69,119]]]);
    return migratePositions(JSON.parse(localStorage.getItem(narrow+':'+JSON.stringify({...bank,x:45}))||localStorage.getItem(narrow)),22);
  }
  try {
    let saved=JSON.parse(localStorage.getItem(storageKey)||localStorage.getItem(oldSlotKey));
    if(!saved)saved=migratePositions(JSON.parse(localStorage.getItem(previousKey)||localStorage.getItem(legacyKey)),0);
    if(!saved)saved=fromPriorBoard();
    if(Array.isArray(saved)&&saved.length===pieces.length-game.extras.length)saved.push(...original.slice(saved.length));
    if(Array.isArray(saved)&&saved.length===pieces.length&&saved.every(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)&&typeof p.active==='boolean')&&saved.every((p,i)=>fits(i,p,saved)))placeAll(saved);
  } catch { /* Preview storage may be unavailable. Layout source is still usable. */ }
  function updateSource() {
    const group=(name,items,keys)=>name+': [\n'+items.filter(item=>item.active).map(item=>'  { '+keys.map(k=>k+': '+item[k]).join(', ')+' }').join(',\n')+'\n],';
    source.value=group('bumpers',game.bumpers,['x','y','radius','points','power'])+'\n'+group('deflectors',game.deflectors,['x','y','dx','dy','power']);
    source.value+='\n'+group('extraFlippers',game.extras,['x','y','side']);
    const bank=game.laneBank;
    const keys=['x','y','spacing','halfLength','points','bonus'];
    source.value+='\nlaneBank: { '+keys.map(k=>k+': '+bank[k]).join(', ')+' },';
  }
  function align() {
    if(game.phase!=='editing')return;
    handles.forEach((h,i)=>{const p=pieces[i];h.hidden=p.body.active===false;if(h.hidden)return;const pos=view.project(p.body.x,p.body.y,p.z);h.style.left=pos.x+'px';h.style.top=pos.y+'px';});
  }
  function select(i,notice='') {
    selected=i;const {label,body}=pieces[i];
    powerPanel.hidden=body===game.laneBank||pieces[i].pivot;
    if(!powerPanel.hidden){
      const bar=body.dx!==undefined;
      powerPanel.classList.toggle('bar',bar);
      el('piece-power-label').textContent=label+' power';
      el('power-description').textContent=strength[body.power];
      for (const button of levels) {
        const n=Number(button.dataset.power);
        button.hidden=n===0&&!bar;
        button.setAttribute('aria-pressed',String(n===body.power));
      }
    }
    el('deflector-angle-row').hidden = body.dx===undefined;
    if(body.dx!==undefined)angle.value=body.dx===0?'vertical':body.dx*body.dy>0?'left':'right';
    handles.forEach((h,j)=>h.setAttribute('aria-pressed',String(j===i)));
    status.textContent=label+' · X '+body.x+' · Y '+body.y+'. '+notice;
  }
  for(const button of levels)button.addEventListener('click',()=>{
    const {body}=pieces[selected], level=Number(button.dataset.power);
    if(game.phase!=='editing'||pieces[selected].pivot||body===game.laneBank||!body.active||button.hidden)return;
    body.power=level;body.flash=0;
    select(selected,'Power '+level+'.');updateSource();
  });
  angle.addEventListener('change',()=>{
    const piece=pieces[selected];
    if(game.phase!=='editing' || piece.originalDx===undefined)return;
    const i=selected,body=piece.body,old=body.tilt??'original';
    const side=railRange(piece).indexOf(body.x);
    setTilt(piece,angle.value);
    const layout=positions();
    let spot;
    if(side>=0)spot=openOnRail(i,railRange(piece)[side],body.y,layout);
    if(!spot){
      for(const d of offsets){
        const p={x:body.x+d.x,y:body.y+d.y};
        if(fits(i,p,layout)){spot=p;break;}
      }
    }
    if(!spot){setTilt(piece,old);select(i,'Move the deflector to make room for this angle.');return;}
    Object.assign(body,spot);align();select(i,'Angle updated.');updateSource();
  });
  // Search the chosen side in both directions, using the same clearance
  // checks for pointer placement, rail buttons, restore and saved layouts.
  function openOnRail(i,x,y,layout){
    const r=pieces[i].radius;
    const [left]=railRange(pieces[i]);
    const low=x===left?24:35,high=Math.floor((pieces[i].bar?deflectorBottom:104)-r);
    const start=Math.max(low,Math.min(high,Math.round(y)));
    for(let d=0;d<=high-low;d++){
      const above={x,y:start-d},below={x,y:start+d};
      if(above.y>=low&&fits(i,above,layout))return above;
      if(d&&below.y<=high&&fits(i,below,layout))return below;
    }
  }
  for(const [side,id] of ['piece-left','piece-right'].entries())el(id).addEventListener('click',()=>{
    const i=selected,p=pieces[i];
    if(game.phase!=='editing'||(!p.bumper&&!p.bar)||!p.body.active)return;
    const x=railRange(p)[side],y=p.body.y;
    const spot=openOnRail(i,x,y,positions());
    handles[i].focus({preventScroll:true});
    if(!spot){select(i,'No clear space along that rail. Move a nearby piece first.');return;}
    move(i,spot.x,spot.y);
    select(i,spot.y===y?'At the side rail.':'Moved to the nearest opening on this rail.');
  });
  // A fast drag can pass straight over the last legal pixel. Try nearby grid
  // points in distance order so handles follow the rail instead of freezing.
  const offsets=[];
  for(let x=-6;x<=6;x++)for(let y=-6;y<=6;y++)if(x*x+y*y<=36)offsets.push({x,y});
  offsets.sort((a,b)=>a.x*a.x+a.y*a.y-b.x*b.x-b.y*b.y);
  function move(i,x,y,keyboard=false) {
    const piece=pieces[i], body=piece.body, layout=positions();
    const target={x:Math.round(x),y:Math.round(y)};
    let point;
    const hardware=piece.bumper||piece.bar;
    if(!piece.pivot&&!hardware){
      if(fits(i,target,layout))point=target;
    }else if(keyboard){
      const dx=target.x-body.x,dy=target.y-body.y;
      for(let n=Math.max(Math.abs(dx),Math.abs(dy));n>=1;n--){
        const p={x:body.x+n*Math.sign(dx),y:body.y+n*Math.sign(dy)};
        if(fits(i,p,layout)){point=p;break;}
      }
    }else{
      const [lo,hi]=hardware?railRange(piece):pivotRange(body.side);
      const cx=Math.max(lo,Math.min(hi,target.x));
      const bottom=piece.bar?deflectorBottom:104;
      const cy=hardware?Math.max(Math.ceil(6+piece.radius),Math.min(Math.floor(bottom-piece.radius),target.y)):Math.max(18,Math.min(123,target.y));
      if(hardware&&(cx===lo||cx===hi)&&!fits(i,{x:cx,y:cy},layout))point=openOnRail(i,cx,cy,layout);
      if(!point)for(const d of offsets){
        const p={x:cx+d.x,y:cy+d.y};
        if(fits(i,p,layout)){point=p;break;}
      }
      if(!point&&hardware&&Math.min(cx-lo,hi-cx)<=piece.radius){
        point=openOnRail(i,cx-lo<hi-cx?lo:hi,cy,layout);
      }
    }
    if(!point){
      if(hardware){
        const [lo,hi]=railRange(piece);
        const edge=(body.x===lo&&target.x<lo)||(body.x===hi&&target.x>hi);
        select(i,edge?'At the side rail.':'Blocked. Tap a clear spot or choose a rail.');return;
      }
      if(!piece.pivot){select(i,'Leave room for the ball and nearby pieces.');return;}
      const [lo,hi]=pivotRange(body.side);
      const atWall=(target.x<lo&&body.x===lo)||(target.x>hi&&body.x===hi);
      select(i,atWall?'At the side rail.':'Swing blocked. Try a different height or move a nearby piece.');return;
    }
    Object.assign(body,point);align();updateSource();
    select(i,point.x===target.x&&point.y===target.y?'':'Nearest clear position.');
  }
  // A selected flipper, bumper or deflector can jump across obstacles directly to a clear spot.
  host.addEventListener('click',e=>{
    const p=pieces[selected];
    if(game.phase!=='editing'||drag||(!p.pivot&&!p.bumper&&!p.bar)||!p.body.active||e.target.closest('button'))return;
    const box=host.getBoundingClientRect(),o=view.project(0,0,p.z),u=view.project(1,1,p.z);
    handles[selected].focus({preventScroll:true});
    move(selected,(e.clientX-box.left-o.x)/(u.x-o.x),(e.clientY-box.top-o.y)/(u.y-o.y));
  });
  const groups=[
    {id:'b', bodies:game.bumpers, minimum:Math.min(3,table.bumpers.length)},
    {id:'d', bodies:game.deflectors, minimum:Math.min(2,table.deflectors.length)}
  ];
  function updateCounts(){
    for(const p of pieces)if(p.pivot)p.control.checked=p.body.active;
    for(const {id,bodies,minimum} of groups){
      const count=bodies.filter(b=>b.active).length;
      el('count-'+id).textContent=count+' / '+bodies.length;
      el('add-'+id).disabled=count>=bodies.length;
      el('remove-'+id).disabled=count<=minimum;
    }
  }
  function freePosition(index,body){
    const layout=positions();
    if(fits(index,{x:body.x,y:body.y},layout))return {x:body.x,y:body.y};
    if(pieces[index].pivot){
      const spots=[];
      const [lo,hi]=pivotRange(body.side);
      for(let y=18;y<=123;y++)for(let x=lo;x<=hi;x++)spots.push({x,y});
      const d=p=>(p.x-body.x)**2+(p.y-body.y)**2;
      return spots.sort((a,b)=>d(a)-d(b)).find(p=>fits(index,p,layout));
    }
    let best=null,distance=Infinity;
    const [lo,hi]=railRange(pieces[index]);
    for(let y=12;y<=(body.dx===undefined?99:deflectorBottom);y+=2)for(let x=lo;x<=hi;x+=2){
      const d=(x-body.x)**2+(y-body.y)**2;
      if(d<distance&&fits(index,{x,y},layout)){best={x,y};distance=d;}
    }
    return best;
  }
  function changeCount(group,add){
    const active=group.bodies.filter(b=>b.active);
    if(!add&&active.length<=group.minimum)return;
    const body=add?group.bodies.find(b=>!b.active):active[active.length-1];
    if(!body)return;
    const index=pieces.findIndex(p=>p.body===body);
    if(add){
      const spot=freePosition(index,body);
      if(!spot){select(selected,'Move a piece to make room, then try again.');return;}
      Object.assign(body,spot,{active:true,flash:0});
    }else{body.active=false;body.flash=0;}
    align();updateCounts();updateSource();
    const next=add?index:pieces.findIndex(p=>p.body===group.bodies[0]);
    select(next,add?'Added. Drag or use the arrow keys.':pieces[index].tag+' removed.');
    handles[next].focus({preventScroll:true});
  }
  for(const group of groups){
    el('add-'+group.id).addEventListener('click',()=>changeCount(group,true));
    el('remove-'+group.id).addEventListener('click',()=>changeCount(group,false));
  }
  const arrows={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  pieces.forEach((p,i)=>{
    if(p.pivot)p.control.addEventListener('change',()=>{
      if(game.phase!=='editing')return;
      const enabled=p.control.checked;
      if(enabled){
        const point=freePosition(i,p.body);
        if(!point){p.control.checked=false;select(selected,'Make room for the full swing, then try again.');return;}
        Object.assign(p.body,point);
      }
      p.body.active=enabled;
      align();updateSource();
      if(enabled){
        handles[i].focus({preventScroll:true});
        select(i,'Drag the pivot or use the arrow keys.');
      }else{
        const next=selected===i?pieces.findIndex(other=>other.pivot && other.body.active):selected;
        select(next<0?0:next,p.label+' removed.');
      }
    });
    const h=document.createElement('button');h.type='button';h.textContent=p.tag;
    h.className='handle'+(p.pivot?' pivot':p.body.dx!==undefined?' bar':'');h.style.width='29px';h.style.height='26px';h.hidden=true;
    h.setAttribute('aria-label','Move '+p.label.toLowerCase());h.title=p.label+' · drag or use arrow keys';host.append(h);handles.push(h);
    h.addEventListener('focus',()=>select(i));
    h.addEventListener('keydown',e=>{const delta=arrows[e.key];if(!delta)return;e.preventDefault();e.stopPropagation();const n=e.shiftKey?5:1;move(i,p.body.x+n*delta[0],p.body.y+n*delta[1],true);});
    h.addEventListener('pointerdown',e=>{
      if(drag || e.button!==0)return;e.preventDefault();e.stopPropagation();h.focus({preventScroll:true});select(i);
      const start=view.project(p.body.x,p.body.y,p.z),unit=view.project(p.body.x+1,p.body.y+1,p.z);
      drag={id:e.pointerId,i,x:p.body.x,y:p.body.y,px:e.clientX,py:e.clientY,sx:unit.x-start.x,sy:unit.y-start.y};h.setPointerCapture(e.pointerId);
    });
    h.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId&&drag.i===i)move(i,drag.x+(e.clientX-drag.px)/drag.sx,drag.y+(e.clientY-drag.py)/drag.sy);});
    for(const event of ['pointerup','pointercancel','lostpointercapture'])h.addEventListener(event,e=>{if(drag?.id===e.pointerId)drag=null;});
  });
  function show(open) {
    host.classList.toggle('editing',open);toggle.setAttribute('aria-expanded',String(open));toggle.hidden=open;
    el('edit-panel').hidden=el('edit-actions').hidden=!open;
    el('change-keys').hidden=el('art-studio').hidden=open;
    el('play-help').hidden=host.parentElement.querySelector('.buttons').hidden=open;
    handles.forEach((h,i)=>h.hidden=!open||pieces[i].body.active===false);syncControls();updateCounts();
  }
  function start() {
    before=positions();priorPhase=game.phase;priorMessage=el('message').textContent;
    if(pieces[selected].body.active===false)selected=0;
    releaseFlippers();game.phase='editing';show(true);align();updateSource();select(selected);handles[selected].focus({preventScroll:true});
  }
  function finish(apply) {
    let note='';
    if(apply){try{localStorage.setItem(storageKey,JSON.stringify(positions()));note='Layout applied and saved in this browser.';}catch{note='Layout applied for this visit. Copy its layout source to keep it in Midom.';}}
    else placeAll(before);
    drag=null;game.phase=priorPhase;show(false);
    el('message').textContent=apply?note+' '+({ready:'Ready to launch.',paused:'Game paused.',playing:'Ball in play.',over:'Game over.'}[priorPhase]):priorMessage;
    host.focus({preventScroll:true});
  }
  toggle.addEventListener('click',start);el('apply-layout').addEventListener('click',()=>finish(true));el('cancel-layout').addEventListener('click',()=>finish(false));
  el('reset-layout').addEventListener('click',()=>{
    if(!original.every((p,i)=>fits(i,p,original))){select(selected,'Restore the original positions between balls.');return;}
    placeAll(original);if(pieces[selected].body.active===false)selected=0;align();updateCounts();select(selected,'Original layout restored.');updateSource();
  });
  new ResizeObserver(align).observe(host);
}
