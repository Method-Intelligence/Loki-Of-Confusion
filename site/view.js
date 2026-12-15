import * as THREE from '../libraries/three-0.180.0-assets-v1/three.module.min.js';
import { table } from './table.js';
import { createTrails } from './trails.js';
const W=table.width, H=150, colors=table.palette;
function makeCanvas(w,h){const el=document.createElement('canvas');el.width=w;el.height=h;return el;}
function ring(c,x,y,r,color,width){c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke();}
function line(c,x,y,X,Y,color,width){c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();}
function disc(c,x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
function text(c,s,x,y,size,color,max=85){c.fillStyle=color;c.font='900 '+size+'px Arial, sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(s,x,y,max);}
function star(c,x,y,r){c.fillStyle=colors.ink;c.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4, t=i%2?r*.24:r;c.lineTo(x+Math.cos(a)*t,y+Math.sin(a)*t);}c.closePath();c.fill();}
// Center-crop artwork without stretching it. Bumper caps apply a circular clip.
export function cover(c,image,x,y,w,h){
  const ratio=Math.max(w/image.width,h/image.height),sw=w/ratio,sh=h/ratio;
  c.drawImage(image,(image.width-sw)/2,(image.height-sh)/2,sw,sh,x,y,w,h);
}
// A centered portrait between the left rail and launch chute. Keep the full
// 9:16 frame above the flipper pivots, independent of movable hardware.
function paintPortrait(c, image) {
  const height=136, width=height*image.width/image.height;
  const center=W/2-3.5, left=center-width/2, top=1;
  c.save();
  c.fillStyle='#110626';c.fillRect(0,0,W,H);
  // Fan out tapered comic rays along both sides, behind the illustration.
  const inks=['#7018c2','#310c65','#f5118b','#26064f','#9230fc','#33175c'];
  for (const side of [-1,1]) {
    for(let i=0;i<38;i++) {
      const y=i*5-20, endX=center+side*(W/2+8);
      c.beginPath();c.moveTo(center,70);c.lineTo(endX,y);
      c.lineTo(endX,y+1+(i*7%9)*.52);c.closePath();
      c.fillStyle=inks[i%inks.length];c.fill();
    }
  }
  c.shadowColor='#070018';c.shadowBlur=22;
  c.drawImage(image,left,top,width,height);c.shadowBlur=0;
  const fade=c.createLinearGradient(0,129,0,140);
  fade.addColorStop(0,'rgba(15,4,33,0)');fade.addColorStop(1,'#0f0421');
  c.fillStyle=fade;c.fillRect(0,129,W,21);
  c.restore();
}
function makeArt(design){
  const art=makeCanvas(W*8,1200),c=art.getContext('2d');c.scale(8,8);
  const wash=c.createLinearGradient(0,0,90,150);wash.addColorStop(0,colors.felt);wash.addColorStop(.62,'#103d7c');wash.addColorStop(1,'#092851');c.fillStyle=wash;c.fillRect(0,0,W,H);
  if(design.images.portrait) paintPortrait(c,design.images.portrait);
  else if(design.images.surface){
    cover(c,design.images.surface,0,0,W,H);c.fillStyle='rgba(4,22,54,.16)';c.fillRect(0,0,W,H);
  }
  c.fillStyle=design.images.portrait?'#19072f':'#092a52';c.fillRect(W-13,22,13,128);
  if(!design.images.surface && !design.images.portrait){
  c.save();c.globalAlpha=.19;for(let x=5;x<W-15;x+=5)for(let y=6;y<145;y+=5)disc(c,x,y,.16,colors.ink);c.restore();
  c.save();c.translate(W/2-4,48);c.rotate(-.44);for(const r of [32,35,38]){c.strokeStyle=colors.mint;c.lineWidth=r===35?.6:.26;c.beginPath();c.ellipse(0,0,r,r*.55,0,0,2*Math.PI);c.stroke();}c.restore();
  for(const [x,y,r] of [[20,24,2.5],[71,22,1.5],[12,51,1.1],[74,59,2.1],[34,79,1.6],[18,88,1.1],[67,89,1.8],[58,15,1.1]])star(c,x+(W-100)/2,y,r);
  }
  if(!design.images.portrait){
  c.save();c.translate(W/2-4,90);c.rotate(-.13);for(let j=0;j<3;j++)line(c,-24,5+j*1.6,24,5+j*1.6,[colors.accent,colors.gold,colors.mint][j],.85);
  if(design.images.surface){c.fillStyle='#072951bb';c.fillRect(-33,-5,66,8);}
  text(c,design.name.toUpperCase(),0,-1,7.5,colors.ink,64);c.restore();
  for(const x of [W/2-12,W/2-3,W/2+6]){disc(c,x,107,1.5,colors.gold);ring(c,x,107,2.2,colors.mint,.35);}
  }
  text(c,'LAUNCH',W-8,118,1.95,colors.gold,8);for(let y=72;y<107;y+=8){line(c,W-10,y+2,W-8,y,colors.gold,.45);line(c,W-8,y,W-6,y+2,colors.gold,.45);}
  if(design.images.apron){
    const slot=design.images.portrait?[W/2-25.3,141.1,40.6,8.4]:[W/2-25,143,29,6];
    c.save();c.beginPath();c.roundRect(...slot,.75);c.clip();cover(c,design.images.apron,...slot);c.restore();
    text(c,'DRAIN',design.images.portrait?W/2+31:W/2+13,147,2.5,colors.mint,15);
  } else {
    text(c,'DRAIN',W/2-3,147,2.5,colors.mint,18);
  }
  return art;
}
function capArt(b,image){const canvas=makeCanvas(160,160),c=canvas.getContext('2d');c.translate(80,80);disc(c,0,0,78,colors.ink);disc(c,0,0,67,colors.accent);ring(c,0,0,57,colors.ink,3);line(c,-31,-26,31,-26,colors.gold,3);line(c,-31,27,31,27,colors.gold,3);if(image){
    c.save();c.beginPath();c.arc(0,0,68,0,Math.PI*2);c.clip();cover(c,image,-68,-68,136,136);c.restore();
    c.fillStyle='#072951df';c.fillRect(-37,23,74,24);text(c,String(b.points),0,35,20,'#fff',69);
  } else text(c,String(b.points),0,1,42,'#0b2c5a',98);return canvas;}
function drawLaneLights(c,bank){
  const left=-bank.labels.length*bank.spacing/2;
  bank.labels.forEach((label,i)=>{
    const x=left+(i+.5)*bank.spacing, half=bank.spacing*.44;
    const lit=Boolean(bank.lampMask & (1<<i));
    const flash=Boolean(bank.pulseMask & (1<<i));
    const radius=Math.min(half*.88,bank.halfLength*.89);
    c.fillStyle=flash?'#fff2aa':lit?'#bd6a12':'#18072f38';
    c.beginPath();c.roundRect(x-half,-bank.halfLength,2*half,2*bank.halfLength,1);c.fill();
    disc(c,x,0,radius,flash?'#ffffff':lit?'#ffd45a':'#1a073473');
    ring(c,x,0,radius,flash?'#ffffff':lit?'#fff5b6':'#baf6ff',lit?.55:.30);
    c.save();
    if(!lit && !flash){
      c.strokeStyle='#110424';c.lineWidth=1.25;c.lineJoin='round';
      c.font='900 4.65px Arial, sans-serif';c.textAlign='center';c.textBaseline='middle';
      c.strokeText(label,x,.1,2*radius-.6);
    }
    text(c,label,x,.1,lit?5.2:4.65,(lit||flash)?'#30200c':'#fff',2*radius-.6);
    c.restore();
  });
}
// Draw the opaque table first. Decals test depth but never mask the surface behind them.
function textured(canvas, decal = true){const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;return new THREE.MeshBasicMaterial({map,transparent:decal,depthWrite:!decal});}
// Move one illuminated chevron over the five printed launch arrows.
function chuteLights(game) {
  const tile=makeCanvas(120,96), c=tile.getContext('2d');
  c.scale(12,12);
  const glow=c.createRadialGradient(5,4,0,5,4,4);
  glow.addColorStop(0,'#ffb123cf');glow.addColorStop(1,'#ff990000');
  c.fillStyle=glow;c.fillRect(0,0,10,8);
  for(const [color,width] of [['#ffae16',1.8],['#fff9b7',1]]){
    line(c,2.7,5.2,5,3,color,width);line(c,5,3,7.3,5.2,color,width);
  }
  let step=0,last=0;
  function position(){
    const now=performance.now(), count=game.inPlay;
    if(count<2){step=0;last=0;return null;}
    if(game.phase==='playing'){
      if(last)step=(step+Math.min(100,now-last)/(count>=3?90:160))%5;
      last=now;
    }else last=0;
    return 105-8*Math.floor(step);
  }
  return {tile,position};
}
// Transient light on the playfield. Keep the art and the steel balls unobscured.
function hasHit(piece){return piece.active && piece.power>0 && piece.flash>0;}
function paintHits(c,game){
  c.save();
  for(const b of game.bumpers){
    if(!hasHit(b))continue;
    const t=Math.min(1,b.flash/.16), r=b.radius+.8;
    c.globalAlpha=t*(2-t);
    const glow=c.createRadialGradient(b.x,b.y,r-.7,b.x,b.y,r+5+b.power);
    glow.addColorStop(0,'#fffde9');glow.addColorStop(.18,'#ffe53c');
    glow.addColorStop(.46,'#ff9518a0');glow.addColorStop(1,'#ff557000');
    disc(c,b.x,b.y,r+5+b.power,glow);
    ring(c,b.x,b.y,r+.45,'#fffde5',1.05);
  }
  for(const d of game.deflectors){
    if(!hasHit(d))continue;
    const t=Math.min(1,d.flash/.18), alpha=t*(2-t);
    const stroke=(width,color)=>line(c,d.x-d.dx,d.y-d.dy,d.x+d.dx,d.y+d.dy,color,width);
    c.globalAlpha=alpha*.14;
    for(let i=6;i>=1;i--)stroke(4+i*(1.35+d.power*.25),'#14eaff');
    c.globalAlpha=alpha;
    stroke(5.5,'#43f6ff');stroke(3.9,'#efffff');
  }
  c.restore();
}
function make3D(host,game,art,trails){
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,2));host.append(renderer.domElement);
  const scene=new THREE.Scene();scene.background=new THREE.Color('#0b284b');
  const camera=new THREE.OrthographicCamera(-W/2,W/2,75,-75,.1,550);camera.position.set(W/2,-2,300);camera.lookAt(W/2,75,0);
  scene.add(new THREE.HemisphereLight(0xecfaff,0x416579,1.7));const sun=new THREE.DirectionalLight(0xe3f7ff,2.6);sun.position.set(-65,120,150);scene.add(sun);
  const mat=(color,metalness=.2)=>new THREE.MeshStandardMaterial({color,metalness,roughness:.34});
  function mesh(geometry,material,x,y,z){const m=new THREE.Mesh(geometry,material);m.position.set(x,H-y,z);scene.add(m);return m;}
  const chase=chuteLights(game);
  const arrow=mesh(new THREE.PlaneGeometry(10,8),textured(chase.tile),W-8,105,.05);
  const board=mesh(new THREE.PlaneGeometry(W,H),textured(art,false),W/2,75,0);
  // Reuse one transparent board layer, behind hardware and opaque balls.
  const blur=makeCanvas(W*4,H*4), ink=blur.getContext('2d');
  ink.scale(4,4);
  const streak=mesh(board.geometry,textured(blur),W/2,H/2,.085);
  streak.material.map.generateMipmaps=false;
  streak.material.map.minFilter=THREE.LinearFilter;
  streak.visible=false;
  let pausedLayer=false;
  function updateEffects(){
    const hits=game.bumpers.some(hasHit)||game.deflectors.some(hasHit);
    const moving=trails.visible();
    streak.visible=hits||moving;
    const paused=game.phase==='paused';
    if(!streak.visible){pausedLayer=false;return;}
    if(paused && pausedLayer)return;
    pausedLayer=paused;
    ink.clearRect(0,0,W,H);
    if(hits)paintHits(ink,game);
    if(moving)trails.paint(ink);
    streak.material.map.needsUpdate=true;
  }
  function rod(x,y,X,Y,r,material,z){const dx=X-x,dy=Y-y;const m=mesh(new THREE.CapsuleGeometry(r,Math.hypot(dx,dy),4,12),material,(x+X)/2,(y+Y)/2,z);m.rotation.z=Math.atan2(-dy,dx)-Math.PI/2;return m;}
  const railMat=mat(colors.mint,.5),goldMat=mat(colors.gold,.28),pedestal=mat('#142d39');
  for(const [x,y,X,Y] of table.rails)rod(x,y,X,Y,.85,railMat,1);
  const bars=game.deflectors.map(d=>rod(d.x-d.dx,d.y-d.dy,d.x+d.dx,d.y+d.dy,1.35,mat('#9bafff',.18),1.5));
  const bank=game.laneBank,bankWidth=bank.spacing*bank.labels.length;
  const dividerMeshes=Array.from({length:bank.labels.length+1},()=>rod(0,-bank.halfLength,0,bank.halfLength,.85,railMat,1));
  const laneCanvas=makeCanvas(Math.ceil(bankWidth*12),Math.ceil(bank.halfLength*24));
  const laneDecal=mesh(new THREE.PlaneGeometry(bankWidth,bank.halfLength*2),textured(laneCanvas),bank.x,bank.y,.18);
  let paintedMask=-1;
  function updateBank(){
    const mask=bank.lampMask | (bank.pulseMask << bank.labels.length);
    if(mask!==paintedMask){
      const c=laneCanvas.getContext('2d');c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,laneCanvas.width,laneCanvas.height);
      c.translate(laneCanvas.width/2,laneCanvas.height/2);c.scale(laneCanvas.width/bankWidth,laneCanvas.height/(2*bank.halfLength));drawLaneLights(c,bank);
      laneDecal.material.map.needsUpdate=true;paintedMask=mask;
    }
    laneDecal.position.set(bank.x,H-bank.y,.18);
    dividerMeshes.forEach((m,i)=>m.position.set(bank.x-bankWidth/2+i*bank.spacing,H-bank.y,1));
  }
  const caps=game.bumpers.map(b=>{const base=mesh(new THREE.CylinderGeometry(b.radius,b.radius+.45,2.2,40),pedestal,b.x,b.y,1.2);base.rotation.x=Math.PI/2;const cap=mesh(new THREE.CylinderGeometry(b.radius*.95,b.radius,1.6,40),mat(colors.gold),b.x,b.y,2.5);cap.rotation.x=Math.PI/2;const label=mesh(new THREE.CircleGeometry(b.radius*.965,64),textured(capArt(b)),b.x,b.y,3.36);return {base,cap,label};});
  const bats=game.flippers.map(f=>{const body=rod(0,0,table.flipperLength,0,table.flipperRadius,goldMat,2);const pin=mesh(new THREE.CylinderGeometry(1.3,1.3,1.1,24),pedestal,f.x,f.y,4.2);pin.rotation.x=Math.PI/2;return {body,pin};});
  const ballGeo=new THREE.SphereGeometry(table.ballRadius,24,18), ballMat=mat('#f3f5f2',.24);
  const hotBall=mat('#fff4ad',.12,.23);
  hotBall.emissive.set('#ffde72');hotBall.emissiveIntensity=1.15;
  const shadowGeo=new THREE.CircleGeometry(table.ballRadius*1.20,24);
  const shadowMat=new THREE.MeshBasicMaterial({color:'#06272c',transparent:true,depthWrite:false,opacity:.87});
  const ballMeshes=[];
  function addBallMeshes(){
    while(ballMeshes.length<game.balls.length){
      const body=game.balls[ballMeshes.length];
      ballMeshes.push({body,sphere:mesh(ballGeo,ballMat,body.x,body.y,table.ballRadius+.28),
        shadow:mesh(shadowGeo,shadowMat,body.x,body.y,.12)});
    }
  }
  function resize(){const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);const halfH=Math.max(73.7,(W/2+.7)*h/w);camera.top=halfH;camera.bottom=-halfH;camera.right=halfH*w/h;camera.left=-camera.right;camera.updateProjectionMatrix();}
  new ResizeObserver(resize).observe(host);resize();
  camera.updateMatrixWorld();
  function project(x,y,z=0){
    const p=new THREE.Vector3(x,H-y,z).project(camera);
    return {x:(p.x+1)*host.clientWidth/2, y:(1-p.y)*host.clientHeight/2};
  }
  function draw(){
    const y=chase.position();arrow.visible=y!==null;if(arrow.visible)arrow.position.y=H-y;
    updateBank();
    game.flippers.forEach((f,i)=>{
      const {body,pin}=bats[i];
      pin.visible=body.visible=f.active;
      if(!f.active)return;
      const dx=f.side*table.flipperLength*Math.cos(f.angle),dy=table.flipperLength*Math.sin(f.angle);
      pin.position.set(f.x,H-f.y,4.2);
      body.position.set(f.x+dx/2,H-f.y-dy/2,2);
      body.rotation.z=Math.atan2(-dy,dx)-Math.PI/2;
    });
    bars.forEach((bar,i)=>{const d=game.deflectors[i];bar.visible=d.active;if(!d.active)return;bar.position.set(d.x,H-d.y,1.5);bar.rotation.z=Math.atan2(-d.dy,d.dx)-Math.PI/2;bar.material.color.set(d.power===0?colors.mint:'#9bafff');const t=hasHit(d)?d.flash/.18:0;bar.material.emissive.setRGB(t*.38,t*.88,t);});
    caps.forEach(({base,cap,label},i)=>{const b=game.bumpers[i],t=hasHit(b)?b.flash/.16:0;for(const part of [base,cap,label]){part.visible=b.active;part.position.x=b.x;part.position.y=H-b.y;}cap.material.emissive.setRGB(t*.55,t*.24,0);label.position.z=3.36+t*.7;});
    const staged=game.nextBall;
    addBallMeshes();
    const fire=trails.visible();
    for(const {body,sphere,shadow} of ballMeshes){
      sphere.visible=shadow.visible=body.state==='playing'||body===staged;
      if(!sphere.visible)continue;
      const lit=fire&&body.state==='playing';
      sphere.material=lit?hotBall:ballMat;
      shadow.visible=!lit;
      sphere.position.set(body.x,H-body.y,table.ballRadius+.28);
      shadow.position.set(body.x+.65,H-body.y-.85,.12);
    }
    updateEffects();
    renderer.render(scene,camera);}
  function repaint(design){
    function refresh(material,canvas){material.map.image=canvas;material.map.needsUpdate=true;}
    refresh(board.material,makeArt(design));
    caps.forEach(({label},i)=>refresh(label.material,capArt(game.bumpers[i],design.images['bumper'+(i+1)])));
  }
  return {draw,project,repaint};
}
function makeFlat(host,game,art,trails){
  const chase=chuteLights(game);
  const canvas=makeCanvas(600,900);host.replaceChildren(canvas);const c=canvas.getContext('2d');let labels=game.bumpers.map(b=>capArt(b));
  function project(x,y){const w=host.clientWidth,h=host.clientHeight,s=Math.min(w/W,h/H);return {x:(w-W*s)/2+x*s,y:(h-H*s)/2+y*s};}
  function draw(){const w=host.clientWidth,h=host.clientHeight,scale=Math.min(w/W,h/H),dpr=Math.min(devicePixelRatio,2);if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}c.setTransform(dpr,0,0,dpr,0,0);c.fillStyle='#0b284b';c.fillRect(0,0,w,h);c.translate((w-W*scale)/2,(h-H*scale)/2);c.scale(scale,scale);c.drawImage(art,0,0,W,H);
    const arrowY=chase.position();if(arrowY!==null)c.drawImage(chase.tile,W-13,arrowY-4,10,8);
    if(game.bumpers.some(hasHit)||game.deflectors.some(hasHit))paintHits(c,game);
    const fire=trails.visible();if(fire)trails.paint(c);
    const bank=game.laneBank;c.save();c.translate(bank.x,bank.y);drawLaneLights(c,bank);
    for(let i=0;i<=bank.labels.length;i++){const x=(i-bank.labels.length/2)*bank.spacing;line(c,x,-bank.halfLength,x,bank.halfLength,colors.mint,1.7);}c.restore();
    for(const r of table.rails)line(c,...r,colors.mint,1.7);
    for(const d of game.deflectors)if(d.active)line(c,d.x-d.dx,d.y-d.dy,d.x+d.dx,d.y+d.dy,hasHit(d)?'#ffffff':d.power===0?colors.mint:'#a1b6ff',2.7);
    game.bumpers.forEach((b,i)=>{if(!b.active)return;disc(c,b.x,b.y+.7,b.radius+.6,colors.gold);c.drawImage(labels[i],b.x-b.radius,b.y-b.radius,b.radius*2,b.radius*2);if(hasHit(b))ring(c,b.x,b.y,b.radius+.7,colors.ink,.8);});
    for(const f of game.flippers)if(f.active){line(c,f.x,f.y,f.x+f.side*table.flipperLength*Math.cos(f.angle),f.y+table.flipperLength*Math.sin(f.angle),colors.gold,2*table.flipperRadius);disc(c,f.x,f.y,1.2,colors.felt);}
    const staged=game.nextBall;
    for(const ball of game.balls){if(ball.state!=='playing'&&ball!==staged)continue;const {x,y}=ball;
      const lit=fire&&ball.state==='playing';
      if(!lit)disc(c,x+.2,y+.25,table.ballRadius*1.2,'#100924');
      disc(c,x,y,table.ballRadius,lit?'#ffae24':'#b3c6c5');
      if(lit)disc(c,x-.2,y-.3,table.ballRadius*.84,'#fffaad');
      disc(c,x-.6,y-.8,.85,'#fffbed');}}
  function repaint(design){art=makeArt(design);labels=game.bumpers.map((b,i)=>capArt(b,design.images['bumper'+(i+1)]));}
  return {draw,project,repaint};
}
export function createView(host,game){
  const art=makeArt({name:table.name,images:{}}), trails=createTrails(game);
  let view;
  try{view=make3D(host,game,art,trails);}catch(error){view=makeFlat(host,game,art,trails);}
  return {...view,sampleMotion:trails.sample};
}
