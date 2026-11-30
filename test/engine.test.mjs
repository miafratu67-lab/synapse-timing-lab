import assert from 'node:assert/strict';
import test from 'node:test';
import {defaults, simulate, schedule, explore, benchmark} from '../engine.mjs';

test('isolated pair matches the analytical potentiation and depression rules',()=>{
  const s={...defaults,pairs:1,delay:37,tauPre:33,tauPost:17};
  assert(Math.abs(simulate(s).delta-s.gain*Math.exp(-37/33))<1e-15);
  assert(Math.abs(simulate({...s,delay:-37}).delta+s.gain*s.depression*Math.exp(-37/17))<1e-15);
});

test('equal-time order is explicit even across overlapping trains',()=>{
  assert.deepEqual(schedule({...defaults,pairs:1,delay:0}).map(e=>e.kind),['pre','post']);
  const s={...defaults,delay:15,interval:15,burst:3,pairs:3};
  const events=schedule(s);
  assert(events.every((e,i)=>i===0||e.time>=events[i-1].time));
  assert.deepEqual(events.filter(row=>row.time===80).map(row=>row.kind),['pre','post']);
  assert.equal(events.length,18);
});

test('zero learning preserves initial weight and saturated updates remain bounded',()=>{
  assert.equal(simulate({...defaults,gain:0,weight:.33}).weight,.33);
  const high = simulate({...defaults,pairs:40,gain:.12,delay:2});
  const low = simulate({...defaults,pairs:40,gain:.12,delay:-2});
  assert.equal(high.weight,1);assert.equal(low.weight,0);
  assert(high.clipped>0&&low.clipped>0);
  assert([...high.trace,...low.trace].every(row=>row.weight>=0&&row.weight<=1));
});

test('sweep cells agree with direct runs and standalone and trace calculations agree',()=>{
  const s={...defaults,pairs:40,burst:3,interval:15,delay:10};
  const map = explore(s);
  assert.equal(map.grid[0][map.delays.indexOf(10)],simulate(s).delta);
  assert.equal(map.curve[map.delays.indexOf(10)],simulate(s).delta);
  assert.equal(simulate(s,false).weight,simulate(s).weight);
  assert.throws(()=>simulate({...s,pairs:NaN}),RangeError);
});

test('benchmark reports parity, mismatches and reports without the selected protocol',()=>{
  const row={settings:defaults,finalWeight:simulate(defaults).weight};
  const port=results=>({engine:'Brian2',results});
  assert(benchmark(port([row]),defaults).selected);
  assert(benchmark(port([row]),defaults).passed);
  assert(!benchmark(port([row]),{...defaults,delay:-12}).selected);
  assert(!benchmark(port([{...row,finalWeight:row.finalWeight-.000001}]),defaults).passed);
  assert.throws(()=>benchmark(port([{...row,finalWeight:null}]),defaults));
});
