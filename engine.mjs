export const defaults = Object.freeze({
  delay: 12, pairs: 14, interval: 90, tauPre: 20, tauPost: 20,
  gain: 0.04, depression: 1.1, weight: 0.5, burst: 1
});

const ranges = {
  delay: [-60, 60, true], pairs: [1, 40, true], interval: [15, 150, true],
  tauPre: [5, 80], tauPost: [5, 80], gain: [0, 0.12], depression: [0.25, 2],
  weight: [0, 1], burst: [1, 3, true]
};

export function validate(settings) {
  for (const [key, [min, max, integer]] of Object.entries(ranges)) {
    const value = settings[key];
    if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
      throw new RangeError(`Invalid experiment parameter: ${key}`);
    }
  }
  return settings;
}

export function schedule(settings) {
  const s = validate(settings);
  const events = [];
  for (let pair = 0; pair < s.pairs; pair++) {
    const anchor = 65 + pair * s.interval;
    for (let spike = 0; spike < s.burst; spike++) {
      const time = anchor + spike * 5;
      events.push({time, kind: 'pre'}, {time: time + s.delay, kind: 'post'});
    }
  }
  return events.sort((a, b) => a.time - b.time || Number(a.kind === 'post') - Number(b.kind === 'post'));
}

export function simulate(settings, detailed = true) {
  const events = schedule(settings);
  let weight = settings.weight;
  let pre = 0;
  let post = 0;
  let previousTime = 0;
  let clipped = 0;
  const trace = detailed ? [{time: 0, kind: 'start', weight, pre, post, change: 0}] : null;
  for (const {time, kind} of events) {
    const elapsed = time - previousTime;
    pre *= Math.exp(-elapsed / settings.tauPre);
    post *= Math.exp(-elapsed / settings.tauPost);
    const change = kind === 'post' ? settings.gain * pre : -settings.gain * settings.depression * post;
    const next = weight + change;
    const bounded = Math.min(1, Math.max(0, next));
    if (next !== bounded) clipped++;
    if (kind === 'pre') pre++;
    else post++;
    trace?.push({time, kind, weight: bounded, pre, post, change: bounded - weight});
    weight = bounded;
    previousTime = time;
  }
  return {weight, delta: weight - settings.weight, clipped, trace};
}

export function explore(settings) {
  const delays = Array.from({length: 61}, (_, i) => -60 + i * 2);
  const intervals = [15, 20, 25, 30, 40, 50, 60, 75, 90, 105, 120, 135, 150];
  return {
    delays, intervals,
    curve: delays.map(delay => simulate({...settings, delay}, false).delta),
    grid: intervals.map(interval => delays.map(delay => simulate({...settings, delay, interval}, false).delta))
  };
}

export function benchmark(report, settings) {
  if (report?.engine !== 'Brian2' || !Array.isArray(report.results) || !report.results.length) {
    throw Error('Choose a JSON report produced by reference/brian_reference.py.');
  }
  const rows = report.results.map(row => {
    const requested = validate(row.settings ?? {});
    if (!Number.isFinite(row.finalWeight) || row.finalWeight < 0 || row.finalWeight > 1) {
      throw Error('A reported reference weight is invalid.');
    }
    const browser = simulate(requested, false).weight;
    return {error: Math.abs(browser - row.finalWeight), requested};
  });
  const selected = rows.some(row => Object.keys(defaults).every(key => row.requested[key] === settings[key]));
  const maxError = rows.reduce((max, row) => Math.max(max, row.error), 0);
  return {count: rows.length, maxError, passed: maxError <= 1e-9, selected};
}
