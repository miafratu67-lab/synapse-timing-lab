import {defaults, simulate, explore, benchmark} from './engine.mjs';

const find = selector => document.querySelector(selector);
const formats = (value, digits = 3) => Number(value).toFixed(digits);
const signed = value => (value < -0.0005 ? '−' : value >= 0.0005 ? '+' : '') + formats(Math.abs(value));
const presets = {
  classic: defaults, single: {...defaults,pairs:1},
  burst: {...defaults,pairs:18,burst:3,interval:20,delay:5,gain:.021},
  asymmetric: {...defaults, tauPre:38,tauPost:12,delay:-25,interval:40,pairs:24}
};
const controls = [
  ['delay','Post − pre delay',-60,60,1,' ms'], ['pairs','Train repetitions',1,40,1,''],
  ['interval','Repetition interval',15,150,1,' ms'], ['burst','Spikes per train',1,3,1,''],
  ['tauPre','Pre-trace decay',5,80,1,' ms'], ['tauPost','Post-trace decay',5,80,1,' ms'],
  ['gain','Potentiation gain',0,.12,.001,''], ['depression','Depression ratio',.25,2,.01,'×'],
  ['weight','Initial weight',0,1,.01,'']
];
let settings = {...defaults};
try {
  const saved = JSON.parse(localStorage.getItem('synapse-lab-v2') ?? 'null');
  if (saved) {
    simulate(saved,false);
    settings = {...defaults,...saved};
  }
} catch {}
let current;
let reversed;
let map;
let sourceReport;
let runFrame;
let drawFrame;
let heatBox;

const inputMap = new Map();
for (const [key,label,min,max,step,unit] of controls) {
  const wrapper = Object.assign(document.createElement('div'),{className:'control'});
  const caption = Object.assign(document.createElement('label'),{htmlFor:key,textContent:label});
  const output = document.createElement('output');
  output.setAttribute('for',key);
  const input = Object.assign(document.createElement('input'),{id:key,type:'range',min,max,step});
  caption.append(output);
  wrapper.append(caption,input);
  find('#controls').append(wrapper);
  inputMap.set(key,{input,output,unit});
  input.addEventListener('input',()=>{
    settings = {...settings,[key]:input.valueAsNumber};
    output.value = settings[key] + unit;
    find('#preset').value = 'custom';
    cancelAnimationFrame(runFrame);
    runFrame = requestAnimationFrame(update);
  });
}
function set(next) {
  settings = {...next};
  for (const [key,{input,output,unit}] of inputMap) {
    input.value = settings[key];
    output.value = settings[key] + unit;
  }
  find('#preset').value = Object.keys(presets).find(id =>
    Object.keys(defaults).every(key=>presets[id][key]===settings[key])) ?? 'custom';
  cancelAnimationFrame(runFrame);
  update();
}

const theme = getComputedStyle(document.documentElement);
const colors = Object.fromEntries(['accent','reverse','alternate','muted','grid','graph','ink'].map(k=>
  [k,theme.getPropertyValue('--'+k).trim()]));

function axes(id,xMin,xMax,yMin,yMax,{bottom=26,suffix='',xValues,yValues}={}) {
  const canvas = find(id);
  const {width,height} = canvas.getBoundingClientRect();
  const density = Math.max(1, Math.min(2, devicePixelRatio));
  canvas.width = Math.round(width*density);
  canvas.height = Math.round(height*density);
  const ctx = canvas.getContext('2d');
  ctx.scale(density,density);
  const left = 43, right = width-17, top = 15, end = height-bottom;
  const x = v => left+(right-left)*(v-xMin)/(xMax-xMin);
  const y = v => end-(end-top)*(v-yMin)/(yMax-yMin);
  const line = (points,color,size=1) => {
    ctx.beginPath();ctx.strokeStyle = color;ctx.lineWidth=size;
    points.forEach(([a,b],i)=>i ? ctx.lineTo(a,b) : ctx.moveTo(a,b));ctx.stroke();
  };
  ctx.font='11px ui-monospace, monospace';ctx.fillStyle=colors.muted;
  for(const v of yValues ?? Array.from({length:5},(_,i)=>yMin+(yMax-yMin)*i/4)){
    line([[left,y(v)],[right,y(v)]],colors.grid);
    ctx.fillText(String(+v.toFixed(2)),5,y(v)+4);
  }
  for(const v of xValues ?? Array.from({length:5},(_,i)=>Math.round(xMin+(xMax-xMin)*i/4))){
    const label=v+suffix;
    const tw=ctx.measureText(label).width;
    ctx.fillText(label,Math.max(2,Math.min(width-tw-2,x(v)-tw/2)),height-7);
  }
  return {ctx,width,height,left,right,top,end,x,y,line};
}

function tracePoints(result,stop,x,y) {
  const points = [[x(0),y(result.trace[0].weight)]];
  for (let i=1;i<result.trace.length;i++) {
    points.push([x(result.trace[i].time),y(result.trace[i-1].weight)],
      [x(result.trace[i].time),y(result.trace[i].weight)]);
  }
  points.push([x(stop),y(result.weight)]);
  return points;
}

function draw() {
  const endTime = Math.max(current.trace.at(-1).time,reversed.trace.at(-1).time)+15;
  const time = axes('#trace',0,endTime,0,1,{bottom:58,suffix:' ms'});
  time.line(tracePoints(reversed,endTime,time.x,time.y),colors.reverse,1.6);
  time.line(tracePoints(current,endTime,time.x,time.y),colors.accent,2);
  for (const [kind,y,color] of [['pre',time.end+15,colors.accent],['post',time.end+29,colors.alternate]]) {
    time.ctx.fillStyle=colors.muted;time.ctx.fillText(kind,5,y+3);
    time.ctx.fillStyle=color;
    for(const row of current.trace) if(row.kind===kind) time.ctx.fillRect(time.x(row.time)-1,y-4,2,8);
  }
  const lag = axes('#curve',-60,60,-1,1,{xValues:[-60,-30,0,30,60]});
  lag.line([[lag.left,lag.y(0)],[lag.right,lag.y(0)]],colors.muted);
  lag.line(map.curve.map((number,i)=>[lag.x(map.delays[i]),lag.y(number)]),colors.accent,2);
  lag.line([[lag.x(settings.delay),lag.top],[lag.x(settings.delay),lag.end]],colors.alternate);
  lag.ctx.fillStyle=colors.accent;
  lag.ctx.beginPath();lag.ctx.arc(lag.x(settings.delay),lag.y(current.delta),3.5,0,2*Math.PI);lag.ctx.fill();

  const heat = axes('#heat',-61,61,0,map.intervals.length,{xValues:[-60,-30,0,30,60],yValues:[]});
  const columnWidth=(heat.right-heat.left)/map.delays.length;
  const rowHeight=(heat.end-heat.top)/map.intervals.length;
  heatBox = {left:heat.left,top:heat.top,columnWidth,rowHeight};
  for(let row=0; row<map.intervals.length; row++) {
    const y=heat.top+row*rowHeight;
    if(row%3===0 || row===map.intervals.length-1) {
      heat.ctx.fillStyle=colors.muted;heat.ctx.fillText(String(map.intervals[row]),7,y+rowHeight*.7);
    }
    for(let col=0;col<map.delays.length;col++) {
      const value=map.grid[row][col];
      heat.ctx.fillStyle=value<0?'rgba(243,166,143,'+(.07+Math.sqrt(-value)*.86)+')':
        'rgba(128,236,200,'+(.07+Math.sqrt(value)*.86)+')';
      if(Math.abs(value)<1e-12) heat.ctx.fillStyle='#203039';
      heat.ctx.fillRect(heat.left+col*columnWidth,y,columnWidth+.1,rowHeight+.1);
    }
  }
  const selectedRow=map.intervals.indexOf(settings.interval);
  if(selectedRow!==-1){
    heat.ctx.strokeStyle=colors.ink;heat.ctx.lineWidth=1;
    heat.ctx.strokeRect(heat.x(settings.delay)-2,heat.top+selectedRow*rowHeight,4,rowHeight);
  }
}

function refreshReference() {
  const note = find('#reference');
  if(!sourceReport){note.textContent='No reference results loaded.';return;}
  try{
    const r=benchmark(sourceReport,settings);
    note.textContent=(r.passed?'PASS':'FAIL')+' · '+r.count+' protocols · maximum error '+r.maxError.toExponential(3)
      +(r.selected?' · current protocol included.':' · current protocol outside the report.');
  }catch(error){note.textContent=error.message;}
}

function update() {
  current=simulate(settings);reversed=simulate({...settings,delay:-settings.delay});
  map=explore(settings);
  find('#delta').textContent=signed(current.delta);
  find('#weight').textContent=formats(current.weight);
  find('#reverse').textContent=signed(reversed.delta);
  find('#clipped').textContent=current.clipped+'/'+(current.trace.length-1);
  try{localStorage.setItem('synapse-lab-v2',JSON.stringify(settings));}catch{}
  refreshReference();draw();
}
function download(name,data,type) {
  const url=URL.createObjectURL(new Blob([data],{type}));
  Object.assign(document.createElement('a'),{href:url,download:name}).click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
find('#preset').addEventListener('change',e=>set(presets[e.target.value]));
find('#flip').addEventListener('click',()=>set({...settings,delay:-settings.delay}));
find('#reset').addEventListener('click',()=>set(defaults));
find('#csv').addEventListener('click',()=>{
  const cols=['time','kind','weight','pre','post','change'];
  const data=[cols.join(','),...current.trace.map(row=>cols.map(key=>row[key]).join(','))].join('\n');
  download('synapse-events.csv',data,'text/csv');
});
find('#json').addEventListener('click',()=>download('synapse-protocol.json',JSON.stringify([settings],null,2),'application/json'));
find('#heat').addEventListener('click',e=>{
  const rect=e.currentTarget.getBoundingClientRect();
  const col=Math.floor((e.clientX-rect.left-heatBox.left)/heatBox.columnWidth);
  const row=Math.floor((e.clientY-rect.top-heatBox.top)/heatBox.rowHeight);
  if(map.delays[col]!==undefined&&map.intervals[row]!==undefined)
    set({...settings,delay:map.delays[col],interval:map.intervals[row]});
});
let uploadId=0;
find('#file').addEventListener('change',async e=>{
  const file=e.target.files?.[0];
  if(!file)return;
  const id=++uploadId;
  try{
    if(file.size>2_000_000)throw Error('The benchmark report must be smaller than 2 MB.');
    const candidate=JSON.parse(await file.text());
    if(id!==uploadId)return;
    benchmark(candidate,settings);
    sourceReport=candidate;
    refreshReference();
  }catch(error){
    if(id!==uploadId)return;
    sourceReport=undefined;
    find('#reference').textContent=error.message;
  }
});
window.addEventListener('resize',()=>{
  cancelAnimationFrame(drawFrame);drawFrame=requestAnimationFrame(draw);
});
set(settings);
