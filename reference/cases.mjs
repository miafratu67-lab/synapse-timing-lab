import {defaults} from '../engine.mjs';
const variations = [
  {}, {delay:-12}, {delay:0}, {pairs:1,delay:40}, {pairs:1,delay:-40},
  {pairs:40,delay:2,gain:0.1}, {pairs:40,delay:-2,gain:0.1},
  {burst:3,interval:15,delay:10}, {burst:3,interval:15,delay:-15},
  {interval:20,delay:49,tauPre:40,tauPost:9,weight:0.18},
  {pairs:40,burst:3,delay:17,gain:0}, {delay:-60,interval:15,burst:2}
];
console.log(JSON.stringify(variations.map(change=>({...defaults,...change})),null,2));
