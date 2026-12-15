import { table } from './table.js';

// Both the collision engine and the renderer use these same live objects.
export function createLayoutEditor(host, game, view, releaseFlippers, syncControls) {
  const el = id => document.getElementById(id);
  const toggle = el('edit-table');
  const source = el('layout-source');
  const status = el('piece-position');
  const angle = el('deflector-angle');
  const pieces = [
    ...game.bumpers.map((body,i) => ({body,label:'Bumper '+(i+1),tag:'B'+(i+1),radius:body.radius,z:3.4})),
    ...game.deflectors.map((body,i) => ({body,label:'Deflector '+(i+1),tag:'D'+(i+1),originalDx:body.dx,originalDy:body.dy,radius:Math.hypot(body.dx,body.dy)+1.35,z:1.5})),
    {body:game.laneBank,label:'Rollover bank',tag:'ABC',radius:game.laneBank.halfLength+.85,z:1}
  ];
  const positions = () => pieces.map(({body}) => ({x:body.x,y:body.y,active:body.active!==false,
    ...(body.dx===undefined ? {} : {tilt:body.tilt ?? 'original'})}));
  const original = positions();
  const legacyKey = 'midom.pinball.layout.v1:'+JSON.stringify([table.layoutId ?? table.name,table.bumpers,table.deflectors,table.rails]);
  const previousKey = legacyKey+':'+JSON.stringify(table.laneBank);
  const storageKey = 'slots-v2:'+previousKey;
  let selected=0, before, priorPhase, priorMessage, drag;
  const handles=[];
  function setTilt(piece, tilt='original') {
    const {body,originalDx,originalDy}=piece;
    const length=Math.hypot(originalDx,originalDy);
    let dx=originalDx, dy=originalDy;
    if(tilt==='vertical'){dx=0;dy=length;}
    if(tilt==='left' || tilt==='right'){
      dx=Math.abs(originalDx);dy=Math.abs(originalDy);
      if(!dx || !dy){dx=length*4/Math.hypot(4,5);dy=length*5/Math.hypot(4,5);}
      if(tilt==='right')dy=-dy;
    }
    Object.assign(body,{dx,dy,tilt});
  }
  function placeAll(layout) {
    layout.forEach((p,i)=>{
      const piece=pieces[i];Object.assign(piece.body,{x:p.x,y:p.y,active:p.active!==false});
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
  const deflectorBottom=Math.min(...table.flippers.map(f=>f.y))-2*table.ballRadius;
  function fits(i,p,layout) {
    if(p?.active===false)return true;
    const r=pieces[i].radius,gap=2*table.ballRadius;
    if(!Number.isFinite(p?.x)||!Number.isFinite(p?.y))return false;
    const isBar=pieces[i].originalDx!==undefined;
    const bottom=isBar?deflectorBottom:104;
    return centers(i,p).every(center=>{
      if(center.x-r<4||center.x+r>table.width-16||center.y-r<6||center.y+r>bottom)return false;
      if(isBar && table.flippers.some(f=>flipperClearance(center,f)<r+table.flipperRadius+gap))return false;
      if(table.rails.some(rail=>distanceToRail(center,rail)<r+.85+gap))return false;
      if((priorPhase==='playing'||priorPhase==='paused')&&game.balls.some(b=>b.state==='playing' && Math.hypot(center.x-b.x,center.y-b.y)<r+table.ballRadius+1))return false;
      return layout.every((other,j)=>i===j||other.active===false||centers(j,other).every(q=>Math.hypot(center.x-q.x,center.y-q.y)>=r+pieces[j].radius+gap));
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
  try {
    let saved=JSON.parse(localStorage.getItem(storageKey));
    // The previous top-right corner was one diagonal. Keep compatible visitor layouts.
    if(!saved && table.width===120 && table.rails.length===15){
      const oldRails=[...table.rails.slice(0,3),[92,4,117,24],...table.rails.slice(9)];
      oldRails[6]=[117,24,117,146];
      const key='slots-v2:midom.pinball.layout.v1:'+JSON.stringify([table.layoutId ?? table.name,table.bumpers,table.deflectors,oldRails])+':'+JSON.stringify(table.laneBank);
      saved=JSON.parse(localStorage.getItem(key));
    }
    // The lower returns moved below the editable area. Reuse saved wide-table layouts.
    if(!saved && table.width===120 && table.flippers[0]?.y===134){
      for(const arch of [92,94]){
        const oldRails=[[3,24,13,8],[13,8,25,4],[25,4,arch,4],[arch,4,117,24],
          [3,24,3,99],[3,99,35,119],[117,24,117,146],[117,146,107,146],[107,146,107,35],[107,98,79,119]];
        const oldKey='slots-v2:midom.pinball.layout.v1:'+JSON.stringify([table.layoutId ?? table.name,table.bumpers,table.deflectors,oldRails])+':'+JSON.stringify(table.laneBank);
        saved=JSON.parse(localStorage.getItem(oldKey));
        if(saved)break;
      }
    }
    if(!saved)saved=migratePositions(JSON.parse(localStorage.getItem(previousKey)||localStorage.getItem(legacyKey)),0);
    if(!saved && table.width===120 && table.bumpers.length===3 && table.deflectors.length===2){
      // Bring an existing narrow-table layout across to the center of the wider playfield.
      const narrowKey='midom.pinball.layout.v1:'+JSON.stringify([table.layoutId ?? table.name,[{"x":30,"y":38,"radius":7,"points":100},{"x":63,"y":40,"radius":7,"points":100},{"x":47,"y":63,"radius":8,"points":200}],[{"x":18,"y":77,"dx":4,"dy":5},{"x":72,"y":77,"dx":4,"dy":-5}],[[3,24,13,8],[13,8,25,4],[25,4,74,4],[74,4,97,24],[3,24,3,99],[3,99,25,119],[97,24,97,146],[97,146,87,146],[87,146,87,35],[87,98,69,119]]]);
      saved=migratePositions(JSON.parse(localStorage.getItem(narrowKey+':'+"{\"x\":45,\"y\":20,\"spacing\":10,\"halfLength\":4.5,\"points\":75,\"bonus\":300}")||localStorage.getItem(narrowKey)),10);
    }
    if(Array.isArray(saved)&&saved.length===pieces.length&&saved.every(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)&&typeof p.active==='boolean')&&saved.every((p,i)=>fits(i,p,saved)))placeAll(saved);
  } catch { /* Preview storage may be unavailable. Layout source is still usable. */ }
  function updateSource() {
    const group=(name,items,keys)=>name+': [\n'+items.filter(item=>item.active).map(item=>'  { '+keys.map(k=>k+': '+item[k]).join(', ')+' }').join(',\n')+'\n],';
    source.value=group('bumpers',game.bumpers,['x','y','radius','points'])+'\n'+group('deflectors',game.deflectors,['x','y','dx','dy']);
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
    el('deflector-angle-row').hidden = body.dx===undefined;
    if(body.dx!==undefined)angle.value=body.dx===0?'vertical':body.dx*body.dy>0?'left':'right';
    handles.forEach((h,j)=>h.setAttribute('aria-pressed',String(j===i)));
    status.textContent=label+' · X '+body.x+' · Y '+body.y+'. '+notice;
  }
  angle.addEventListener('change',()=>{
    const piece=pieces[selected];
    if(game.phase!=='editing' || piece.originalDx===undefined)return;
    setTilt(piece,angle.value);select(selected,'Angle updated.');updateSource();
  });
  function move(i,x,y) {
    const point={x:Math.round(x),y:Math.round(y)};
    if(!fits(i,point,positions())) {select(i,'Leave room for the ball and nearby pieces.');return;}
    Object.assign(pieces[i].body,point);align();select(i);updateSource();
  }
  const groups=[
    {id:'b', bodies:game.bumpers, minimum:Math.min(3,table.bumpers.length)},
    {id:'d', bodies:game.deflectors, minimum:Math.min(2,table.deflectors.length)}
  ];
  function updateCounts(){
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
    let best=null,distance=Infinity;
    for(let y=12;y<=(body.dx===undefined?99:deflectorBottom);y+=2)for(let x=10;x<=table.width-20;x+=2){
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
    const h=document.createElement('button');h.type='button';h.textContent=p.tag;
    h.className='handle'+(p.body.dx!==undefined?' bar':'');h.style.width='29px';h.style.height='26px';h.hidden=true;
    h.setAttribute('aria-label','Move '+p.label.toLowerCase());h.title=p.label+' · drag or use arrow keys';host.append(h);handles.push(h);
    h.addEventListener('focus',()=>select(i));
    h.addEventListener('keydown',e=>{const delta=arrows[e.key];if(!delta)return;e.preventDefault();e.stopPropagation();const n=e.shiftKey?5:1;move(i,p.body.x+n*delta[0],p.body.y+n*delta[1]);});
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
