import { retainPixels } from './art-recovery.js';
import { createTemplates, splitSheet } from './templates.js';
import { createAssetSession } from '../libraries/three-0.180.0-assets-v1/MidomAssets.js';
import { table } from './table.js';

// Midom resolves each relative alias against the viewer's revision-scoped asset grant.
const projectImage = /^\.\.\/assets\/[A-Za-z0-9_-]+\.(?:png|jpe?g|webp)$/i;

function fitImage(image, slot) {
  const canvas = document.createElement('canvas');
  canvas.width = slot.width;
  canvas.height = slot.height;
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  const scale = slot.circular ? slot.width / Math.hypot(width, height)
    : Math.min(slot.width / width, slot.height / height);
  const w = width * scale;
  const h = height * scale;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, (slot.width-w)/2, (slot.height-h)/2, w, h);
  return canvas;
}

export function createArtStudio(game, view) {
  const nameField = document.getElementById('custom-name');
  const status = document.getElementById('art-status');
  const header = document.getElementById('marquee-art');
  const images = {};
  let name = table.name;
  const slots = [
    {id:'surface', width:table.width*8, height:1200},
    ...game.bumpers.map((_, i) => ({id:'bumper'+(i+1), width:256, height:256, circular:true})),
    {id:'marquee', width:1000, height:200}, {id:'apron', width:580, height:120}
  ];

  function paint() {
    view.repaint({name, images});
    document.getElementById('theme').textContent = name;
    document.getElementById('table-name').textContent = name;
    header.hidden = !images.marquee;
    header.parentElement.classList.toggle('has-art', Boolean(images.marquee));
    header.parentElement.classList.toggle('printed-title', Boolean(images.marquee) && name===table.name && table.artwork.cabinetAtlas==='../assets/loki-cabinet.png' && !table.artwork.marquee);
    if (images.marquee) {
      header.width = images.marquee.width;
      header.height = images.marquee.height;
      header.getContext('2d',{willReadFrequently:true}).drawImage(images.marquee, 0, 0);
      retainPixels(header);
    }
  }
  function applyName() {
    name = nameField.value.trim() || table.name;
    nameField.value = name;
    paint();
    status.textContent = 'Table name applied: '+name+'.';
  }
  nameField.value = name;
  document.getElementById('apply-name').addEventListener('click', applyName);
  nameField.addEventListener('keydown', e => {
    if (e.key === 'Enter') {e.preventDefault(); applyName();}
  });
  document.getElementById('art-studio').addEventListener('toggle', e => {
    if (e.currentTarget.open && game.phase === 'playing') game.pause();
  });

  async function loadProjectArt() {
    const configured = [...slots,{id:"bumperAtlas"},{id:"cabinetAtlas"}].filter(slot => table.artwork?.[slot.id]);
    const allowed = configured.filter(slot => projectImage.test(table.artwork[slot.id]));
    const failed = configured.filter(slot => !allowed.includes(slot)).map(slot => slot.id);
    if (allowed.length) {
      const aliases = [...new Set(allowed.map(slot => table.artwork[slot.id]))];
      const extracted = {};
      const session = await createAssetSession({assets:aliases, draco:false});
      try {
        await Promise.all(aliases.map(async alias => {
          const placements = allowed.filter(slot => table.artwork[slot.id] === alias);
          try {
            const texture = await session.loadTexture(alias);
            for (const slot of placements) {
              if(slot.id==='surface' && alias==='../assets/loki-playfield.png') {
                // Keep this full portrait for the illustrated cabinet. Copy it before the asset session closes.
                images.portrait=fitImage(texture.image,{width:720,height:1280});
              } else if(slot.id.endsWith('Atlas')) Object.assign(extracted,splitSheet(texture.image,slot.id));
              else images[slot.id]=fitImage(slot.id==='surface'?splitSheet(texture.image,'surface').surface:texture.image,slot);
            }
          } catch { failed.push(...placements.map(slot => slot.id)); }
        }));
        for(const [key,img] of Object.entries(extracted)) if(!images[key]) images[key]=img;
        for(const image of Object.values(images))retainPixels(image);
        paint();
      } finally { session.dispose(); }
    }
    if (failed.length) status.textContent = 'Check the Project Media bindings for '+failed.join(', ')+'.';
  }
  createTemplates(game);
  loadProjectArt().catch(() => {status.textContent = 'Check the image bindings in the Midom page editor.';});
}
