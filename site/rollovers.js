// Times are seconds from the first ding. Both the lamps and audio use this score.
const patterns = [[0], [0, .19], [0, .15, .30, .62, .77, .92, 1.24, 1.39, 1.54]];
const maskOf = lit => lit.reduce((mask, on, i) => mask | (Number(on) << i), 0);

export function createRolloverLights() {
  const queue = [];
  function collect(bank, stage, lane, now) {
    const beats = patterns[stage - 1];
    const complete = stage === bank.labels.length;
    const all = (1 << bank.labels.length) - 1;
    const start = Math.max(now + .04, queue.at(-1)?.end ?? 0);
    const cue = {beats, start, end: start + beats.at(-1) + .19,
      lit: complete ? all : maskOf(bank.lit), pulse: complete ? all : 1 << lane};
    queue.push(cue);
    return cue;
  }
  function update(bank, now) {
    while (queue.length && now >= queue[0].end) queue.shift();
    const cue = queue[0];
    bank.lampMask = cue ? cue.lit : maskOf(bank.lit);
    const elapsed = cue ? now - cue.start : 0;
    bank.pulseMask = cue && cue.beats.some(t => elapsed >= t && elapsed < t + .085) ? cue.pulse : 0;
  }
  return {collect, update};
}
