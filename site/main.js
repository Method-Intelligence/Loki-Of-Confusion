import { setupFlipperKeys } from './flipper-keys.js';
import { createRolloverLights } from './rollovers.js';
import { createTableSound } from './sound.js';
import { createArtStudio } from './art-studio.js';
import { table } from './table.js';
import { createGame } from './physics.js';
import { createView } from './view.js';
import { createLayoutEditor } from './layout-editor.js';
const byId=id=>document.getElementById(id);
const field=byId('field'), launch=byId('launch'), pause=byId('pause');
const buttons=[byId('left'),byId('right')];
byId('theme').textContent=byId('table-name').textContent=table.name;
const sound=createTableSound(byId('game-sound'));
for (const button of document.querySelectorAll('[data-preview-hit]')) {
  button.addEventListener('click', () => { sound.unlock(); sound.play(button.dataset.previewHit, null, text => { byId('sound-take').textContent = text; }); });
}
const lights = createRolloverLights();
let rewardTimer;
const reward=byId('reward');
function showReward(text) {
  clearTimeout(rewardTimer);
  reward.textContent=text;
  rewardTimer=setTimeout(()=>{reward.textContent='';},1900);
}
const game = createGame((message, effect, stage, lane) => {
  byId('message').textContent = message;
  if (effect === 'lane') {
    if (stage===game.laneBank.labels.length) showReward(game.queued?'CHAOS ×9':'+1 BALL');
    const cue = lights.collect(game.laneBank, stage, lane, performance.now()/1000);
    sound.play(effect, cue);
  } else if (effect) sound.play(effect);
  sync();
});
const view=createView(field,game);
byId('lane-points').textContent=game.laneBank.points;
byId('lane-bonus').textContent=game.laneBank.bonus;
const gravity=byId('ball-gravity'), gravityPanel=byId('gravity-panel');
const resetGravity=byId('gravity-reset'), gravityValue=byId('gravity-value'), gravityNote=byId('gravity-note');
const gravityKey='midom.pinball.gravityPercent.v1';
try {
  const saved=localStorage.getItem(gravityKey);
  if(saved!==null) game.setGravity(Number(saved));
} catch { /* The game retains its setting across replays even in a sandbox. */ }
function syncGravity(){
  const locked=game.gravityLocked, percent=game.gravityPercent;
  gravityPanel.hidden=game.phase==='editing';
  gravityPanel.classList.toggle('locked',locked);
  gravity.disabled=locked;
  resetGravity.disabled=locked||percent===100;
  const hint=locked?'Locked until game over':game.phase==='over'?'Ready for the next game':'Locks on first launch';
  if(gravityNote.textContent!==hint)gravityNote.textContent=hint;
  if(gravityValue.value!==percent+'%' || !gravity.hasAttribute('aria-valuetext')){
    gravity.value=String(percent);
    gravityValue.value=percent+'%';
    gravity.setAttribute('aria-valuetext',percent+' percent of normal gravity');
  }
}
function chooseGravity(percent){
  game.setGravity(percent);
  gravity.value=String(game.gravityPercent);
  syncGravity();
  try { localStorage.setItem(gravityKey,String(game.gravityPercent)); } catch {}
}
gravity.addEventListener('input',()=>chooseGravity(gravity.valueAsNumber));
resetGravity.addEventListener('click',()=>{chooseGravity(100);gravity.focus({preventScroll:true});});
function sync(){
  syncGravity();
  byId('table-audio').hidden=game.phase==='editing';
  sound.setPhase(game.phase);

  byId('score').textContent=String(game.score).padStart(6,'0');
  byId('ball-count').textContent=game.inPlay;
  byId('reserve-count').textContent=game.reserve+game.queued;
  byId('reserve-count').classList.toggle('full', game.reserve===8 || game.queued>0);
  launch.classList.toggle('chaos', game.queued>0);
  if(game.phase==='over') reward.textContent='';
  const available=game.nextBall;
  launch.textContent=game.phase==='over'?'Play again':game.queued?'Chaos ×'+game.queued:!available?'All launched':game.inPlay?'Launch next ball':'Launch ball';
  launch.disabled=game.phase!=='over' && (game.queued>0 || !available || game.phase==='editing' || game.phase==='paused');
  pause.disabled=game.phase!=='playing'&&game.phase!=='paused';
  pause.textContent=game.phase==='paused'?'Resume game':'Pause game';
}
function focusTable(){field.focus({preventScroll:true});}
const power=byId('launch-power');
function showPower(){
  byId('power-value').value=power.value+'%';
  power.setAttribute('aria-valuetext',power.value+' percent');
}
power.addEventListener('input',showPower);showPower();
function fire(){focusTable();sound.unlock();game.launch(power.valueAsNumber);}
launch.addEventListener('click',fire);
pause.addEventListener('click',()=>{game.pause();focusTable();});
const held=[new Set(),new Set()];
function flip(i,source,pressed){
  if(pressed && !held[i].size && game.phase!=='paused' && game.phase!=='editing'){sound.unlock();sound.play('flipper');}
  if(pressed)held[i].add(source);else held[i].delete(source);game.flippers[i].down=held[i].size>0;buttons[i].classList.toggle('on',game.flippers[i].down);}
function release(){held.forEach((set,i)=>{set.clear();flip(i,'',false);});}
buttons.forEach((button,i)=>{
  button.addEventListener('pointerdown',e=>{e.preventDefault();focusTable();button.setPointerCapture(e.pointerId);flip(i,e.pointerId,true);});
  for(const name of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(name,e=>flip(i,e.pointerId,false));
  button.addEventListener('click',e=>{if(e.detail===0){flip(i,'activate',true);setTimeout(()=>flip(i,'activate',false),110);}});
});
const {keys,dialog:keyDialog}=setupFlipperKeys(game,field,release,focusTable);
window.addEventListener('keydown',e=>{
  if(keyDialog.open || game.phase==='editing' || e.defaultPrevented)return;
  if((e.target===power || e.target===gravity || e.target===byId('music-level')) && e.code==='Space' && !e.ctrlKey && !e.metaKey && !e.altKey){
    e.preventDefault();if(!e.repeat)fire();return;
  }
  if(e.ctrlKey||e.altKey||e.metaKey||e.target.closest('summary,a,input,textarea,select,[contenteditable]')||e.target.closest('#workshop,#art-studio'))return;
  if(keys.has(e.code)){e.preventDefault();if(!e.repeat)flip(keys.get(e.code),e.code,true);}
  else if(e.code==='Space'&&!e.target.closest('button')){e.preventDefault();if(!e.repeat)fire();}
  else if(e.code==='KeyP'&&!e.repeat){e.preventDefault();game.pause();}
});
window.addEventListener('keyup',e=>{if(keys.has(e.code))flip(keys.get(e.code),e.code,false);});
function suspend(){release();if(game.phase==='playing')game.pause();}
window.addEventListener('blur',suspend);document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();});
field.addEventListener('pointerdown',e=>{if(game.phase!=='editing' && e.target.tagName!=='BUTTON')focusTable();});
createLayoutEditor(field,game,view,release,sync);
createArtStudio(game,view);
byId('message').textContent='Ready. Launch your first ball.';sync();
const laneCount = byId('lane-count');
let lastMask = -1;
// Advance the gradient continuously so changes of speed never jump between colors.
const sky = byId('midom-sky');
const stillSky = matchMedia('(prefers-reduced-motion: reduce)');
let skyPhase = Math.PI / 2, skySpeed = 0;
function updateSky(dt) {
  if (stillSky.matches || document.hidden || game.phase === 'paused' || game.phase === 'editing') return;
  let fastest = 0;
  for (const ball of game.balls) {
    if (ball.state === 'playing') fastest = Math.max(fastest, Math.hypot(ball.vx, ball.vy));
  }
  // Physics caps speed at 155. Ease into fast shots and coast after a drain.
  const target = Math.min(1, fastest / 155);
  skySpeed += (target - skySpeed) * (1 - Math.exp(-dt / (target > skySpeed ? 0.16 : 0.55)));
  const turnsPerSecond = 1 / 9 + skySpeed * (1 / 3 - 1 / 9);
  skyPhase = (skyPhase + dt * turnsPerSecond * Math.PI * 2) % (Math.PI * 2);
  sky.style.setProperty('--sky-x', (25 * (Math.cos(skyPhase) - 1)).toFixed(3) + '%');
}
let last = performance.now();
function frame(now) {
  game.advance((now-last)/1000,view.sampleMotion);
  updateSky(Math.min(0.08, Math.max(0, (now-last)/1000)));
  last = now;
  const bank = game.laneBank;
  lights.update(bank, performance.now()/1000);
  if (bank.lampMask !== lastMask) {
    lastMask = bank.lampMask;
    const count = bank.labels.filter((_, i) => lastMask & (1 << i)).length;
    laneCount.textContent = count+' / '+bank.labels.length;
  }
  view.draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
