import {readFileSync} from 'node:fs';
import {benchmark,defaults} from '../engine.mjs';
const [reportFile, casesFile] = process.argv.slice(2);
const report = JSON.parse(readFileSync(reportFile));
const cases = JSON.parse(readFileSync(casesFile));
if (report.results.length !== cases.length || !report.results.every((row,i)=>
  Object.keys(defaults).every(key=>row.settings[key]===cases[i][key]))) {
  throw Error('Report does not match the required cases.');
}
const result = benchmark(report,defaults);
console.log(JSON.stringify(result,null,2));
if (!result.passed) process.exitCode = 1;
