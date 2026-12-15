// Gottlieb Bronco (1977), recorded by schafferdavid, CC0, Freesound pack 25508.
// Each row holds a project alias, gain, and optional playback offset in seconds.
const samples = {
  bumper: [
    ['../assets/Bronco77-Bumper-01.wav', .54, .024],
    ['../assets/Bronco77-Bumper-02.wav', .53, .018],
    ['../assets/Bronco77-Bumper-03.wav', .65, .018]
  ],
  deflector: [
    ['../assets/Bronco77-Deflector-01.wav', .50, .015],
    ['../assets/Bronco77-Deflector-02.wav', .42, .011],
    ['../assets/Bronco77-Deflector-03.wav', .43, .014]
  ],
  flipper: [
    ['../assets/Bronco77-Flipper-01.wav', .38, .012],
    ['../assets/Bronco77-Flipper-02.wav', .40, .010],
    ['../assets/Bronco77-Flipper-03.wav', .42, .012]
  ],
  drain: [
    ['../assets/Bronco77-Drain-01.wav', 1.65, .047],
    ['../assets/Bronco77-Drain-02.wav', 1.55, .045]
  ],
  launch: [['../assets/Bronco77-Plunger.wav', .94, .032]],
  lane: [['../assets/pinball-lane.mp3', .63]]
};

// Random order without replacement. A new round cannot start with the last hit.
function makePicker(clips) {
  let bag = [], previous;
  return () => {
    if (!bag.length) bag = clips.slice();
    const options = bag.length > 1 ? bag.filter(c => c !== previous) : bag;
    previous = options[Math.floor(Math.random() * options.length)];
    bag.splice(bag.indexOf(previous), 1);
    return previous;
  };
}

const rolloverBell = [[1046.5, 0, 0.17, 0.19]];

function ringBell(context, output, notes, now = context.currentTime) {
  // Inharmonic upper partials die away first, leaving the pitch of the bell.
  for (const [pitch, delay, decay, level] of notes) {
    const start = now + delay;
    for (const [multiple, strength, tail] of [[1, 1, 1], [2.71, 0.32, 0.46], [4.13, 0.13, 0.23]]) {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      const end = start + decay * tail;
      oscillator.frequency.value = pitch * multiple;
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(level * strength, start + 0.002);
      envelope.gain.exponentialRampToValueAtTime(0.0001, end);
      oscillator.connect(envelope).connect(output);
      oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
      oscillator.start(start);
      oscillator.stop(end);
    }
  }
}

export function createTableSound(button) {
  const files = Object.values(samples).flat();
  const bytes = new Map(files.map(([path]) => [path,
    fetch(new URL(path, import.meta.url)).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null)
  ]));
  const banks = new Map(), voices = new Set();
  let context, master, enabled = true, ready = 0, generation = 0, lastLaunch;
  try { enabled = localStorage.getItem('midom.pinball.muted') !== 'yes'; } catch {}
  // The song and the effects share a clock and limiter but have separate gains.
  // A long-lived loop stays out of the short effects voice pool.
  const music=document.getElementById('game-music'),mix=document.getElementById('music-mix');
  const level=document.getElementById('music-level'),pct=document.getElementById('music-pct');
  const state=document.getElementById('song-state');
  let musicOn=false,phase='ready',musicBus,track,loop,loading=false,offset=0,started=0;
  function musicLabel(){
    music.textContent=musicOn?'Music on':'Music off';
    music.setAttribute('aria-pressed',String(musicOn));
    mix.hidden=!musicOn&&!state.dataset.error;
    level.parentElement.hidden=!musicOn;
    const text=state.dataset.error || (loading?'Loading…':loop?'Looping':phase==='paused'||phase==='editing'?'Paused':'On launch');
    if(state.textContent!==text)state.textContent=text;
  }
  function setVolume(){
    pct.value=level.value+'%';
    level.setAttribute('aria-valuetext',level.value+' percent');
    if(musicBus)musicBus.gain.setTargetAtTime(level.valueAsNumber/100,context.currentTime,.016);
  }
  function stopLoop(){
    if(!loop)return;
    offset=(offset+context.currentTime-started)%track.duration;
    loop.stop();loop.disconnect();loop=null;
  }
  function unavailable(){
    musicOn=false;loading=false;stopLoop();state.dataset.error='Unavailable · retry';musicLabel();
  }
  function syncMusic(){
    const playing=musicOn&&phase==='playing'&&!document.hidden;
    if(!playing)stopLoop();
    if(phase==='over')offset=0;
    if(playing&&track&&!loop){
      if(context.state!=='running')context.resume().catch(unavailable);
      loop=context.createBufferSource();loop.buffer=track;loop.loop=true;
      loop.connect(musicBus);started=context.currentTime;loop.start(started,offset);
    }
    musicLabel();
  }
  function setPhase(next){
    if(phase===next)return;
    phase=next;syncMusic();
  }
  async function loadTrack(){
    if(loading||track)return;
    loading=true;musicLabel();
    try{
      const response=await fetch(new URL('../assets/prettyjohn1-funky-funky-music_33sec-599191.mp3',import.meta.url));
      if(!response.ok)throw Error('Music unavailable');
      track=await context.decodeAudioData(await response.arrayBuffer());
      loading=false;syncMusic();
    }catch{if(musicOn)unavailable();else loading=false;}
  }
  level.addEventListener('input',setVolume);
  music.addEventListener('click',()=>{
    delete state.dataset.error;
    musicOn=!musicOn;
    if(musicOn){
      unlock();
      if(!musicBus){unavailable();return;}
      loadTrack();
    }
    syncMusic();
  });
  setVolume();musicLabel();
  function label() {
    button.textContent = enabled ? 'Effects on' : 'Effects off';
    button.setAttribute('aria-pressed', String(enabled));
  }
  function unlock() {
    if (!enabled && !musicOn) return;
    try {
      if (!context) {
        context = new AudioContext({latencyHint:'interactive'});
        master = context.createGain();
        master.gain.value = enabled ? .8 : 0;
        // Tame coincident peaks without making individual impacts pump.
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -5;
        limiter.knee.value = 4;
        limiter.ratio.value = 12;
        limiter.attack.value = .002;
        limiter.release.value = .10;
        master.connect(limiter).connect(context.destination);
        musicBus=context.createGain();
        musicBus.gain.value=level.valueAsNumber/100;
        musicBus.connect(limiter);
        for (const [event, rows] of Object.entries(samples)) {
          // Each bank becomes playable independently of the other downloads.
          const bank = {pick:null};
          banks.set(event, bank);
          bank.loading = Promise.all(rows.map(async ([path, gain, offset=0], i) => {
            try {
              const data = await bytes.get(path);
              if (!data) return;
              const buffer = await context.decodeAudioData(data);
              ready++;
              return {buffer, gain, offset, number:i+1};
            } catch { return null; }
          })).then(results => {
            const valid = results.filter(Boolean);
            if (valid.length) bank.pick = makePicker(valid);
            button.title = ready+' of '+files.length+' game sounds ready';
          });
        }
        bytes.clear();
      }
      if (context.state !== 'running') context.resume().catch(() => {});
    } catch { button.title = 'Audio playback unavailable in this browser'; }
  }
  function playSample(clip, event, when) {
    const source = context.createBufferSource();
    const volume = context.createGain();
    source.buffer = clip.buffer;
    const level = volume.gain;
    level.setValueAtTime(0, when);
    level.linearRampToValueAtTime(clip.gain, when+.0015);
    if (event === 'launch') {
      // The recording includes later rail hits. Let live collisions supply those.
      if (lastLaunch) {
        lastLaunch.volume.gain.setTargetAtTime(0,when,.006);
        lastLaunch.source.stop(when+.026);
      }
      lastLaunch = {source, volume};
      level.setValueAtTime(clip.gain,when+.30);
      level.linearRampToValueAtTime(0,when+.50);
    }
    source.connect(volume).connect(master);
    voices.add(source);
    source.onended = () => {
      voices.delete(source);
      if (lastLaunch?.source === source) lastLaunch = null;
      source.disconnect(); volume.disconnect();
    };
    source.start(when, clip.offset);
    if (event === 'launch') source.stop(when+.51);
  }
  function play(event, cue, report) {
    const bank = banks.get(event);
    if (!enabled) { report?.('Turn on Effects to listen.'); return; }
    if (!context || !bank) { report?.('Audio is unavailable.'); return; }
    const since = performance.now(), token = generation;
    function start() {
      if (!enabled || token !== generation || context.state !== 'running') return;
      if (!cue && !report && event !== 'launch' && performance.now()-since > 300) return;
      const now = context.currentTime;
      const stamp = cue && context.getOutputTimestamp?.();
      const origin = !cue ? now : stamp?.performanceTime > 0
        ? stamp.contextTime + cue.start - stamp.performanceTime/1000
        : now + cue.start - performance.now()/1000;
      for (const offset of cue?.beats ?? [0]) {
        if (cue && origin + offset < now - .08) continue;
        const when = Math.max(now, origin + offset);
        if (event === 'lane') ringBell(context, master, rolloverBell, when);
        const clip = bank.pick?.();
        if (!clip) { report?.('Recording unavailable.'); continue; }
        playSample(clip, event, when);
        if (report) {
          const name = event === 'launch' ? 'Plunger' : event[0].toUpperCase()+event.slice(1);
          report(name + (samples[event].length > 1 ? ' · Take '+clip.number : ''));
        }
      }
    }
    if (bank.pick && context.state === 'running') start();
    else Promise.all([bank.loading, context.resume()]).then(start).catch(() => report?.('Audio is unavailable.'));
  }
  button.addEventListener('click', () => {
    enabled = !enabled;
    generation++;
    if (enabled) unlock();
    else {
      for (const voice of voices) voice.stop();
      lastLaunch = null;
    }
    if (master) master.gain.setValueAtTime(enabled ? .8 : 0, context.currentTime);
    try { localStorage.setItem('midom.pinball.muted', enabled ? 'no' : 'yes'); } catch {}
    label();
  });
  label();
  return {unlock, play, setPhase};
}
