import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMatrix, solveSystem, matrixOperation, complexOperation, realFunction, derivative, integral} from '../src/studio-math.js';
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<=tol, a+' ≠ '+b);
test('matrix text supports decimal comma, newline/semicolon and rejects malformed or oversized data',()=>{
  assert.deepEqual(parseMatrix('1,5 2; 3 4'),[[1.5,2],[3,4]]);
  for(const s of ['1 2\n3','1 NaN','1 2 3 4 5 6 7 8','1e999',''])assert.throws(()=>parseMatrix(s));
});
test('Gaussian pivoting, rectangular overdetermined systems and residual',()=>{
  const solved=solveSystem([[0,1,3],[2,1,7],[4,2,14]]);
  assert.equal(solved.kind,'unique');assert.deepEqual(solved.solution,[2,3]);near(solved.residual,0);
  assert.ok(solved.steps.some(s=>s.includes('↔')));
});
test('system distinguishes inconsistent and underdetermined solutions',()=>{
  assert.equal(solveSystem([[1,2,3],[2,4,7]]).kind,'none');
  const ind=solveSystem([[1,2,3],[2,4,6]]);
  assert.equal(ind.kind,'infinite');assert.deepEqual(ind.free,[1]);
  assert.equal(solveSystem([[0,0,1]]).kind,'none');
  assert.equal(solveSystem([[0,0,0]]).kind,'infinite');
});
test('small-scale independent system',()=>{
  const s=solveSystem([[1e-15,0,2e-15],[0,2e-15,6e-15]]);
  assert.equal(s.kind,'unique');near(s.solution[0],2);near(s.solution[1],3);
});
test('determinant respects row swaps and inverse satisfies identity',()=>{
  let a=[[0,2],[3,4]];
  near(matrixOperation('det',a).value,-6);
  assert.equal(matrixOperation('det',[[1,2],[2,4]]).value,0);
  assert.throws(()=>matrixOperation('inverse',[[1,2],[2,4]]));
  const result=matrixOperation('multiply',a,matrixOperation('inverse',a).value).value;
  result.forEach((row,i)=>row.forEach((value,j)=>near(value,+ (i===j))));
});
test('matrix arithmetic checks shape',()=>{
  assert.deepEqual(matrixOperation('multiply',[[1,2,3]],[[4,5],[6,7],[8,9]]).value,[[40,46]]);
  assert.deepEqual(matrixOperation('transpose',[[1,2]]).value,[[1],[2]]);
  assert.deepEqual(matrixOperation('add',[[1,2]],[[3,4]]).value,[[4,6]]);
  assert.throws(()=>matrixOperation('multiply',[[1,2]],[[1,2]]));assert.throws(()=>matrixOperation('det',[[1,2]]));
});
test('complex arithmetic and argument',()=>{
  assert.deepEqual(complexOperation('multiply',[3,4],[1,-2]).value,[11,-2]);
  assert.deepEqual(complexOperation('conjugate',[3,4]).value,[3,-4]);
  const z=complexOperation('divide',[3,4],[1,-2]).value;
  near(z[0],-1);near(z[1],2);
  near(complexOperation('abs',[3,4]).value,5);near(complexOperation('arg',[0,1]).value,Math.PI/2);
  assert.throws(()=>complexOperation('divide',[3,4],[0,0]));assert.throws(()=>complexOperation('arg',[0,0]));
  const scaled=complexOperation('divide',[1e280,1e280],[1e280,1e280]).value;near(scaled[0],1);near(scaled[1],0);
});
test('calculus parser is bounded, rejects statements, variables, units and dangerous/non-smooth functions explicitly',()=>{
  near(realFunction('2*x+sin(pi/2)')(3),7);
  for(const s of ['globalThis.alert(1)','x=1','x;1','abc','2km','fact(2)','x!','x'.repeat(301)])assert.throws(()=>realFunction(s));
  assert.throws(()=>realFunction('1/x')(0));assert.throws(()=>realFunction('tan(pi/2)')(0));
});
test('derivative numerical values and domain checks',()=>{
  near(derivative('x^3',2).value,12);near(derivative('sin(x)',0).value,1);
  assert.throws(()=>derivative('abs(x)',0));assert.throws(()=>derivative('sqrt(x)',0));
});
test('finite integral, reversed bounds, singularities and zero interval',()=>{
  near(integral('x^2',0,3).value,9);
  near(integral('sin(x)',Math.PI,0).value,-2);
  near(integral('x^2',2,2).value,0);
  assert.throws(()=>integral('1/x',-1,1));assert.throws(()=>integral('sqrt(x)',-1,1));
});
test('bounded polynomial algebra differentiates and integrates term by term',async()=>{
  const {polynomialAnalysis}=await import('../src/studio-math.js');
  const p=polynomialAnalysis('poly-derivative','(x+2)^3 - 3*x');
  assert.equal(p.formula,'3x^2 + 12x + 9');
  assert.equal(polynomialAnalysis('poly-derivative','5').formula,'0');
  assert.equal(polynomialAnalysis('poly-integral','3*x^2 - 4').formula,'x^3 − 4x + C');
  assert.throws(()=>polynomialAnalysis('poly-derivative','x^13'));
  assert.throws(()=>polynomialAnalysis('poly-derivative','sin(x)'));
  assert.throws(()=>polynomialAnalysis('poly-integral','1/x'));
});
