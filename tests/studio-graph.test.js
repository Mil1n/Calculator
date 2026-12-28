import test from 'node:test';
import assert from 'node:assert/strict';
import {compileGraph} from '../src/math.js';
import {analyzeCurves,sampleCurve} from '../src/studio-graph.js';

const approx=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);
test('intersections and local extrema using restricted expressions',()=>{
  const results=analyzeCurves([compileGraph('x^2-a',{variables:{a:1}}),compileGraph('0')],-3,3);
  assert.equal(results.intersections.length,2);
  approx(results.intersections[0].x,-1);approx(results.intersections[1].x,1);
  assert.equal(results.extrema.length,1);approx(results.extrema[0].x,0);approx(results.extrema[0].y,-1);
});
test('tangent intersection detected without sign change',()=>{
  const r=analyzeCurves([x=>(x-.12345)**2,x=>0],-2,2);
  assert.equal(r.intersections.length,1);approx(r.intersections[0].x,.12345);
});
test('asymptote is neither intersection nor extremum',()=>{
  const a=analyzeCurves([compileGraph('1/(x-0.123)'),compileGraph('0')],-2,2);
  assert.equal(a.intersections.length,0);assert.equal(a.extrema.length,0);
  const segments=sampleCurve(compileGraph('1/(x-.123)'),-2,2,-10,10);
  assert.ok(segments.length>=2);
  assert.ok(segments.every(s=>s.every(([x])=>x<.123)||s.every(([x])=>x>.123)));
});
test('domain gaps are not bridged',()=>{
  const segments=sampleCurve(compileGraph('sqrt(x)'),-1,4,-1,3);
  assert.ok(segments.length);assert.ok(segments.flat().every(([x,y])=>x>=0&&Number.isFinite(y)));
});
test('jump and coincident functions do not create false features',()=>{
  const r=analyzeCurves([compileGraph('floor(x)'),compileGraph('0.5')],-2,2);
  assert.equal(r.intersections.length,0);assert.equal(r.extrema.length,0);
  const c=analyzeCurves([x=>x,x=>x],-2,2);assert.deepEqual(c.coincident,[[0,1]]);assert.equal(c.intersections.length,0);
});
test('parameter and degree mode follow existing parser',()=>{
  const fn=compileGraph('a*sin(x)',{variables:{a:4},angle:'deg'});approx(fn(90),4);
  assert.throws(()=>compileGraph('window.alert(1)'));
  assert.throws(()=>analyzeCurves([fn],2,2),RangeError);
});
