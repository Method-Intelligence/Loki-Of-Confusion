// Bind physical keys so a held Shift or a change in letter case never loses a release.
const defaults = [['KeyZ','ArrowLeft'],['KeyM','ArrowRight']];
const storage = 'midom.pinball.flippers.v1';
const names = new Map(Object.entries({
  ArrowLeft:'←',ArrowRight:'→',ArrowDown:'↓',ArrowUp:'↑',ShiftLeft:'Left Shift',ShiftRight:'Right Shift',
  Comma:',',Period:'.',Slash:'/',Semicolon:';',Quote:"'",BracketLeft:'[',BracketRight:']',
  Minus:'−',Equal:'=',Backslash:'\\',Backquote:'`',NumpadAdd:'Num +',NumpadSubtract:'Num −'
}));
for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if(c!=='P') names.set('Key'+c,c);
for (const c of '0123456789') {names.set('Digit'+c,c);names.set('Numpad'+c,'Num '+c);}
function valid(pair) {
  return Array.isArray(pair) && pair.length===2 && pair.every((side,i)=>
    Array.isArray(side) && ((side.length===1 && names.has(side[0])) ||
    (side.length===2 && side.every((key,k)=>key===defaults[i][k])))) &&
    !pair[0].some(k=>pair[1].includes(k));
}
const label = side => side.map(code=>names.get(code)).join(' / ');
const spoken = side => side.map(code=>code.startsWith('Arrow') ? code.slice(5)+' arrow' : names.get(code)).join(' or ');

export function setupFlipperKeys(game, field, release, focusTable) {
  const byId = id=>document.getElementById(id);
  const dialog=byId('keys-dialog'), open=byId('change-keys'), note=byId('key-feedback');
  const inputs=[byId('bind-left'),byId('bind-right')], save=byId('save-keys');
  const keys = new Map();
  let current=defaults, draft, listening=-1, resume=false, local=true;
  try {
    const stored=JSON.parse(localStorage.getItem(storage));
    if(valid(stored)) current=stored;
  } catch { local=false; }
  function apply() {
    keys.clear();
    current.forEach((side,i)=>{
      side.forEach(code=>keys.set(code,i));
      const flip=byId(i?'right':'left');
      flip.title=(i?'Right':'Left')+' flipper · '+spoken(side);
    });
    for(const id of ['current-keys','key-help']) {
      byId(id).replaceChildren(...current.map(side=>{
        const key=document.createElement('kbd');key.textContent=label(side);return key;
      }));
    }
    const mapping='Left flipper, '+spoken(current[0])+'. Right flipper, '+spoken(current[1])+'.';
    open.setAttribute('aria-label','Change flipper keys. '+mapping);
    field.setAttribute('aria-label','Pinball playfield. '+mapping+' Space to launch and P to pause.');
  }
  function update(message, error=false) {
    inputs.forEach((btn,i)=>{
      btn.setAttribute('aria-pressed',String(listening===i));
      btn.querySelector('kbd').textContent=listening===i?'Press a key…':label(draft[i]);
    });
    save.disabled=listening!==-1;
    note.textContent=message || (local?'Space launches the ball. P pauses the game.':'These settings apply for this visit.');
    note.classList.toggle('error',error);
  }
  open.addEventListener('click',()=>{
    release();
    resume=game.phase==='playing';
    if(resume)game.pause();
    draft=current.slice();listening=-1;
    update(resume?'Game paused. Close to resume.':'');
    dialog.showModal();
  });
  inputs.forEach((btn,i)=>btn.addEventListener('click',()=>{
    listening=listening===i?-1:i;
    update(listening<0?'':'Press the '+(i?'right':'left')+' flipper key. Esc cancels.');
  }));
  byId('shift-pair').addEventListener('click',()=>{
    draft=[['ShiftLeft'],['ShiftRight']];listening=-1;update('Use the Shift key on each side of your keyboard.');
  });
  byId('key-defaults').addEventListener('click',()=>{
    draft=defaults.slice();listening=-1;update('Z and M or the left and right arrows.');
  });
  dialog.addEventListener('keydown',e=>{
    if(listening<0)return;
    if(e.key==='Tab'){listening=-1;update();return;}
    e.preventDefault();e.stopPropagation();
    if(e.repeat)return;
    if(e.key==='Escape'){listening=-1;update();return;}
    if(e.ctrlKey||e.metaKey||e.altKey||!names.has(e.code)) {
      update(e.code==='Space'||e.code==='KeyP'?'Space and P are reserved for launch and pause. Choose another key.':'Try a letter, number, arrow or Shift key.',true);return;
    }
    if(draft[1-listening].includes(e.code)) {
      update('That key controls the other flipper. Choose a different key.',true);return;
    }
    draft[listening]=[e.code];listening=-1;
    update('Choose another flipper or save your keys.');
  });
  save.addEventListener('click',()=>{
    if(listening!==-1||!valid(draft))return;
    current=draft;apply();
    try {localStorage.setItem(storage,JSON.stringify(current));local=true;} catch {local=false;}
    dialog.close();
  });
  byId('cancel-keys').addEventListener('click',()=>dialog.close());
  window.addEventListener('blur',()=>{if(dialog.open){resume=false;listening=-1;update();}});
  dialog.addEventListener('close',()=>{
    release();listening=-1;
    if(resume && game.phase==='paused' && !document.hidden && document.hasFocus())game.pause();
    resume=false;focusTable();
  });
  apply();
  return {keys,dialog};
}
