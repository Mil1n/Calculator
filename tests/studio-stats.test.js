import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNumericData,summarize,pearson,histogram,csvData} from '../src/studio-stats.js';
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-10,actual+' != '+expected);
test('parses semicolon decimal commas and UTF-8 header with quotes',()=>{
 const p=parseNumericData('\uFEFF"Метка; X";"Величина"\r\n1,5;2,25\r\n3;4\r\n',{header:true});
 assert.deepEqual(p.names,['Метка; X','Величина']);assert.deepEqual(p.data,[[1.5,2.25],[3,4]]);
 assert.deepEqual(parseNumericData('1,2\n3,4').data,[[1,2],[3,4]]);
 assert.deepEqual(parseNumericData('1,2 3,5\n2,1 9,5',{delimiter:'space'}).data,[[1.2,3.5],[2.1,9.5]]);
});
test('rejects malformed, non-finite, formula and missing numeric cells',()=>{
 for(const data of ['NaN','Infinity','1e999','1;','1;2\n;','1;2\n3','1;2;3','"1;2','1;=2+2'])assert.throws(()=>parseNumericData(data));
});
test('summary distinguishes population and sample variance; median and quartile interpolation',()=>{
 const s=summarize([1,2,3,4]);near(s.mean,2.5);near(s.sum,10);near(s.median,2.5);near(s.q1,1.75);near(s.q3,3.25);near(s.populationVariance,1.25);near(s.sampleVariance,5/3);
 const single=summarize([5]);assert.equal(single.sampleVariance,null);assert.equal(single.populationVariance,0);
 const huge=summarize([1e308,-1e308]);near(huge.mean,0);assert.equal(huge.populationVariance,null);assert.equal(huge.populationStd,1e308);
});
test('Pearson linear, inverse, no variation and pair mismatch',()=>{
 near(pearson([[1,2],[2,4],[3,6]]),1);near(pearson([[1,6],[2,4],[3,2]]),-1);
 assert.equal(pearson([[1,5],[1,6]]),null);assert.equal(pearson([[1,2]]),null);assert.equal(pearson([[1,2],[3]]),null);
});
test('histogram assigns every sample including right edge and constant data',()=>{
 const bins=histogram([0,1,2,3,4],4);assert.deepEqual(bins.map(b=>b.count),[1,1,1,2]);
 assert.deepEqual(histogram([7,7,7]),[{from:7,to:7,count:3}]);
 assert.equal(histogram([-1e308,1e308],5).reduce((a,b)=>a+b.count,0),2);
});
test('export sanitizes headers against spreadsheet formula interpretation',()=>{
 const parsed=parseNumericData('=FORMULA;Y\n-2;3',{header:true});const csv=csvData(parsed);
 assert.ok(csv.includes('"\'=FORMULA"'));assert.ok(csv.includes('"-2"'));
});
