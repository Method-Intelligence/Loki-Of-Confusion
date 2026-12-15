import { table } from './table.js';
const panels={marquee:[60,60,1160,232],apron:[60,420,1160,240]};
function cells(size){const d=size/3;return Array.from({length:9},(_,i)=>[(i%3+.5)*d,(Math.floor(i/3)+.5)*d,d*.43]);}
function crop(image,x,y,w,h){
  const out=document.createElement('canvas');out.width=Math.round(w);out.height=Math.round(h);
  out.getContext('2d').drawImage(image,x,y,w,h,0,0,out.width,out.height);return out;
}
export function splitSheet(image,id){
  const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height;
  if(!w||!h)throw Error('Missing dimensions');
  if(id==='surface')return {surface:Math.abs(w/h-9/16)<.015?crop(image,0,(h-w*150/table.width)/2,w,w*150/table.width):image};
  const parts={};
  if(id==='bumperAtlas'){
    if(Math.abs(w/h-1)>.02)throw Error('Expected square atlas');
    cells(w).slice(0,5).forEach(([x,y,r],i)=>{const a=r*.97;parts['bumper'+(i+1)]=crop(image,x-a,y-a,2*a,2*a);});
  }else if(id==='cabinetAtlas'){
    if(Math.abs(w/h-16/9)>.04)throw Error('Expected landscape atlas');
    for(const [key,[x,y,a,b]] of Object.entries(panels))parts[key]=crop(image,x*w/1280,y*h/720,a*w/1280,b*h/720);
  }
  return parts;
}
function playfield(ctx,game){
  ctx.save();const scale=ctx.canvas.width/table.width;
  ctx.translate(0,(ctx.canvas.height-150*scale)/2);ctx.scale(scale,scale);ctx.lineWidth=3/scale;
  const line=(x,y,a,b)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke();};
  const ring=(x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.stroke();};
  ctx.strokeRect(.25,.25,table.width-.5,149.5);
  for(const rail of table.rails)line(...rail);
  for(const b of game.bumpers)if(b.active)ring(b.x,b.y,b.radius);
  for(const d of game.deflectors)if(d.active)line(d.x-d.dx,d.y-d.dy,d.x+d.dx,d.y+d.dy);
  const bank=game.laneBank;
  for(let i=0;i<=bank.labels.length;i++){const x=bank.x+(i-bank.labels.length/2)*bank.spacing;line(x,bank.y-bank.halfLength,x,bank.y+bank.halfLength);}
  for(const f of game.flippers)if(f.active){ctx.save();ctx.translate(f.x,f.y);ctx.scale(f.side,1);ctx.rotate(.38);const r=table.flipperRadius;ctx.beginPath();ctx.roundRect(-r,-r,table.flipperLength+2*r,2*r,r);ctx.stroke();ctx.restore();}
  ctx.strokeRect(table.width/2-25,143,29,6);ctx.translate(table.width/2-4,90);ctx.rotate(-.13);ctx.strokeRect(-33,-5,66,8);ctx.restore();
}
export function createTemplates(game){
  const el=id=>document.getElementById('ai-'+id),canvas=el('map'),ctx=canvas.getContext('2d');
  const options={
    surface:['Playfield','Keep the center 720 × 750 area for the table. The top and bottom 265 pixels are trimmed. Leave the slanted title strip and hardware outlines clear.'],
    bumperAtlas:['Bumper atlas','Center nine distinct medallions in the circles. Read left to right, then down. The first five supply bumpers 1–5. The other four are spare designs. Keep important details inside the rims.'],
    cabinetAtlas:['Cabinet artwork','Fill the upper 1160 × 232 marquee and lower 1160 × 240 apron with matching horizontal illustrations. Leave breathing room around each edge.']
  };
  let kind='surface',file='';
  function words(){
    const [title,note]=options[kind];
    const prompt='Create '+title.toLowerCase()+' artwork for a pinball machine at '+canvas.width+' × '+canvas.height+'. Theme — '+(el('theme').value.trim()||'retro arcade')+'. Follow the Canny guide precisely. '+note+' Use rich color and crisp edges. Omit lettering, scores, numbers, labels and watermarks. Do not draw the white guide lines.';
    el('prompt').value=prompt;
    el('agent').value='Help me customize my Midom pinball draft using '+file+'. Use the finished image I provide, or help me generate one separately in Midom with this prompt. Confirm any credit use with me first.\n\n'+prompt+'\n\nUse the actual returned Project filename and format (PNG, JPEG or WebP). Keep the whole frame. Bind it under Project Media using an unused alias with the matching extension. If your tools cannot bind media, guide me through Save And Bind Media. Set artwork.'+kind+' in /site/table.js to the relative alias, for example ../assets/'+kind+'.webp for WebP. Preserve existing individual overrides and gameplay. Preview the crop and scoring labels, then save a checkpoint without publishing.';
  }
  function render(){
    const square=kind==='bumperAtlas',n=Number(el('resolution').value);
    canvas.width=square?n:kind==='surface'?720:1280;canvas.height=square?n:kind==='surface'?1280:720;
    ctx.fillStyle='black';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.strokeStyle='white';ctx.lineWidth=3;ctx.lineJoin='round';
    if(square)for(const [x,y,r] of cells(n)){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();}
    else if(kind==='surface')playfield(ctx,game);
    else for(const rect of Object.values(panels))ctx.strokeRect(...rect);
    el('square').hidden=!square;el('title').textContent=options[kind][0];el('notes').textContent=options[kind][1];
    el('size').textContent=canvas.width+' × '+canvas.height+' px';file='midom-'+kind+'-'+canvas.width+'x'+canvas.height+'.png';
    el('alias').textContent='/assets/'+kind+'.webp';el('example').textContent=kind+": '../assets/"+kind+".webp'";
    const proof=el('parts'),g=proof.getContext('2d');
    const pieces=Object.values(splitSheet(canvas,kind));
    proof.width=600;proof.height=square?120:kind==='surface'?0:268;proof.hidden=kind==='surface';
    if(square)pieces.forEach((img,i)=>{const x=60+120*i;g.save();g.beginPath();g.arc(x,60,53,0,2*Math.PI);g.clip();g.drawImage(img,x-53,7,106,106);g.restore();g.strokeStyle='#83c3fc';g.lineWidth=3;g.stroke();g.fillStyle='white';g.font='bold 40px sans-serif';g.textAlign='center';g.fillText(i+1,x,74);});
    if(kind==='cabinetAtlas')pieces.forEach((img,i)=>{g.drawImage(img,0,i*138,600,600*img.height/img.width);g.fillStyle='white';g.font='bold 29px sans-serif';g.textAlign='center';g.fillText(i?'Apron':'Marquee',300,70+i*138);});
    el('status').textContent='';el('url').value=canvas.toDataURL('image/png');words();
  }
  const tabs=document.querySelectorAll('#ai-studio [data-kind]');
  for(const tab of tabs)tab.onclick=()=>{kind=tab.dataset.kind;for(const t of tabs)t.setAttribute('aria-pressed',String(t===tab));render();};
  el('theme').oninput=words;el('resolution').onchange=render;
  for(const id of ['apply-layout','cancel-layout'])document.getElementById(id).addEventListener('click',()=>{if(kind==='surface')render();});
  el('save').onclick=()=>{
    if(kind==='surface')render();
    const link=document.createElement('a');link.href=el('url').value;link.download=file;
    link.addEventListener('click',e=>e.stopPropagation());link.click();
    const box=el('url');box.parentElement.open=true;box.focus();box.select();
    el('status').textContent='If your browser blocked the download, press Ctrl+C or Command+C now. Paste the selected address into a new tab and save the PNG.';
  };
  for(const button of document.querySelectorAll('#ai-studio [data-copy]'))button.onclick=async()=>{
    const box=document.getElementById(button.dataset.copy);box.focus();box.select();
    let ok=false;try{ok=document.execCommand('copy');}catch{}
    if(!ok)try{await navigator.clipboard.writeText(box.value);ok=true;}catch{}
    el('status').textContent=ok?'Text selected. If copying is blocked, press Ctrl+C or Command+C.':'Text selected. Press Ctrl+C or Command+C to copy.';
  };
  render();
}
