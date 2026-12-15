// Original one-shots generated in Midom and trimmed in Media Assembly.
const samples = {
  flipper: ['../assets/pinball-flipper.mp3', 0.52],
  bumper: ['../assets/pinball-bumper.mp3', 0.18],
  lane: ['../assets/pinball-lane.mp3', 0.63],
  launch: ['../assets/pinball-launch.mp3', 0.72],
  drain: ['../assets/pinball-drain.mp3', 0.70]
};
// Frequencies are in Hz. Each note has a start offset, ring time and peak level.
const bells = {
  bumper: [[659.25, 0, 0.24, 0.22], [987.77, 0.072, 0.29, 0.17]],
  deflector: [[1318.51, 0, 0.18, 0.16]]
};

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
  const decoded = new Map();
  let context, master, loading;
  let enabled = true;
  try { enabled = localStorage.getItem('midom.pinball.muted') !== 'yes'; } catch {}
  const bytes = Object.entries(samples).map(async ([key, [path]]) => {
    try {
      const response = await fetch(new URL(path, import.meta.url));
      if (response.ok) return [key, await response.arrayBuffer()];
    } catch {}
    return [key, null];
  });
  function label() {
    button.textContent = enabled ? 'Sound on' : 'Sound off';
    button.setAttribute('aria-pressed', String(enabled));
  }
  function unlock() {
    if (!enabled) return;
    try {
      if (!context) {
        context = new AudioContext({latencyHint:'interactive'});
        master = context.createGain();
        master.gain.value = 0.8;
        master.connect(context.destination);
      }
      if (context.state !== 'running') context.resume().catch(() => {});
      if (!loading) loading = Promise.all(bytes.map(async entry => {
        const [key, data] = await entry;
        if (!data) return;
        try { decoded.set(key, await context.decodeAudioData(data)); } catch {}
      })).then(() => { button.title = decoded.size + ' of 5 game sounds ready'; });
    } catch { button.title = 'Audio playback unavailable in this browser'; }
  }
  function play(event, cue) {
    if (!enabled || !context || !loading) return;
    const since = performance.now();
    const key = event === 'deflector' ? 'lane' : event;
    const start = () => {
      const buffer = decoded.get(key);
      if (!enabled || context.state !== 'running' || (!cue && performance.now()-since > 300)) return;
      if (bells[event]) ringBell(context, master, bells[event]);
      const now = context.currentTime;
      const stamp = cue && context.getOutputTimestamp?.();
      const origin = !cue ? now : stamp?.performanceTime > 0
        ? stamp.contextTime + cue.start - stamp.performanceTime/1000
        : now + cue.start - performance.now()/1000;
      for (const offset of cue?.beats ?? [0]) {
        if (cue && origin + offset < now - .08) continue;
        const when = Math.max(now, origin + offset);
        if (event === 'lane') ringBell(context, master, rolloverBell, when);
        if (buffer) playSample(buffer, key, event, when);
      }
    };
    if (decoded.has(key) && context.state === 'running') start();
    else Promise.all([loading, context.resume()]).then(start).catch(() => {});
  }
  function playSample(buffer, key, event, when) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = event === 'deflector' ? 1.7 : 1;
    gain.gain.value = event === 'deflector' ? 0.16 : samples[key][1];
    source.connect(gain).connect(master);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start(when);
  }
  button.addEventListener('click', () => {
    enabled = !enabled;
    if (enabled) unlock();
    if (master) master.gain.setValueAtTime(enabled ? 0.8 : 0, context.currentTime);
    try { localStorage.setItem('midom.pinball.muted', enabled ? 'no' : 'yes'); } catch {}
    label();
  });
  label();
  return {unlock, play};
}
