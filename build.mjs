import {readFileSync, writeFileSync} from 'node:fs';

const read = file => readFileSync(new URL(file,import.meta.url),'utf8');
const js = read('engine.mjs').replace(/^export /gm,'')+'\n'+read('app.mjs').replace(/^import .*\n/m,'');
const html = read('template.html').replace('/* APP_CSS */',()=>read('style.css'))
  .replace('/* APP_JS */',()=> "'use strict';\n"+js.replaceAll('</script','<\\/script'));
writeFileSync(new URL('index.html',import.meta.url),html);
