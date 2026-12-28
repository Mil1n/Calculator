import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseWord, formatWord, wordOperation, parseShiftCount, wordMask,
  parseDecimal, solveOhm, parseResistanceList, equivalentResistance, voltageDivider, decodeResistorBands
} from '../src/studio-engineering.js';

test('64/128-bit conversions preserve integers above Number.MAX_SAFE_INTEGER',()=>{
  const x=parseWord('18_446_744_073_709_551_615',10,64,false);
  assert.equal(x,(1n<<64n)-1n);
  assert.equal(formatWord(x,64).hex,'FFFFFFFFFFFFFFFF');
  assert.equal(formatWord(x,64,true).dec,'-1');
  assert.equal(formatWord(wordMask(128),128).hex,'F'.repeat(32));
  for(const width of [8,16,32,64,128]){
    const raw=(1n<<BigInt(width))-1n, f=formatWord(raw,width);
    assert.equal(parseWord(f.bin,2,width),raw);
    assert.equal(parseWord(f.oct,8,width),raw);
    assert.equal(parseWord(f.dec,10,width),raw);
    assert.equal(parseWord(f.hex,16,width),raw);
  }
});
test('signed decimal ranges and two’s complement bit patterns',()=>{
  assert.equal(parseWord('-128',10,8,true),128n);
  assert.equal(parseWord('127',10,8,true),127n);
  assert.equal(parseWord('0xFF',16,8,true),255n);
  assert.equal(formatWord(parseWord('0b10000000',2,8,true),8,true).dec,'-128');
  for(const s of ['128','-129','255'])assert.throws(()=>parseWord(s,10,8,true));
  assert.throws(()=>parseWord('-1',10,8,false));
  assert.throws(()=>parseWord('100',16,8));
  assert.throws(()=>parseWord('12',2,8));
  assert.throws(()=>parseWord('1__0',16,8));
  assert.throws(()=>parseWord('0x',16,8));
  assert.throws(()=>parseWord('1.5',10,8));
  assert.throws(()=>parseWord('15',10,7));
});
test('bitwise, fixed width wrap and signed/logical shifts',()=>{
  const w=8;
  assert.equal(wordOperation('AND',0xa5n,0xf0n,w),0xa0n);
  assert.equal(wordOperation('OR',0xa0n,0x0fn,w),0xafn);
  assert.equal(wordOperation('XOR',0xffn,0xf0n,w),0x0fn);
  assert.equal(wordOperation('NOT',0x00n,0n,w),0xffn);
  assert.equal(wordOperation('ADD',255n,1n,w),0n);
  assert.equal(wordOperation('SUB',0n,1n,w),255n);
  assert.equal(wordOperation('MUL',128n,2n,w),0n);
  assert.equal(wordOperation('SHL',0x81n,1n,w),2n);
  assert.equal(wordOperation('SHR',0x81n,1n,w,true),0xc0n);
  assert.equal(wordOperation('SHR',0x81n,1n,w,false),0x40n);
  assert.equal(wordOperation('LSR',0x81n,1n,w,true),0x40n);
  assert.equal(wordOperation('SHR',0x81n,99n,w,true),255n);
  assert.equal(wordOperation('SHR',0x01n,99n,w,true),0n);
  assert.equal(wordOperation('SHL',1n,999999999999999999999n,w),0n);
  assert.equal(wordOperation('ROL',0x81n,1n,w),3n);
  assert.equal(wordOperation('ROR',0x81n,1n,w),0xc0n);
  assert.equal(wordOperation('ROL',0x81n,8n,w),0x81n);
  assert.equal(parseShiftCount('1_024'),1024n);
  assert.throws(()=>parseShiftCount('-1'));
});
test('numeric input validation and decimal commas',()=>{
  assert.equal(parseDecimal('2,2'),2.2);
  assert.equal(parseDecimal('1e-3'),0.001);
  assert.equal(parseDecimal('+0'),0);
  for(const value of ['','Infinity','NaN','0x11','1e999','-1','1,2.3','1e-999'])assert.throws(()=>parseDecimal(value));
});
test('Ohm law solves all elementary modes and validates division/educational bounds',()=>{
  const expected={voltage:5,current:0.02,resistance:250,power:0.1};
  assert.deepEqual(solveOhm('voltage',0.02,250),expected);
  assert.deepEqual(solveOhm('current',5,250),expected);
  assert.deepEqual(solveOhm('resistance',5,0.02),expected);
  assert.equal(solveOhm('current',0,100).current,0);
  assert.throws(()=>solveOhm('current',5,0));
  assert.throws(()=>solveOhm('resistance',5,0));
  assert.throws(()=>solveOhm('voltage',1,220));
  assert.throws(()=>solveOhm('current',10,0.1));
});
test('serial and parallel resistance, including ideal zero and unit suffixes',()=>{
  assert.deepEqual(parseResistanceList('100 Ом; 2,2 кОм\n1 МОм; 470Ω'),[100,2200,1000000,470]);
  assert.equal(equivalentResistance([100,220],'series'),320);
  assert.equal(equivalentResistance([100,100],'parallel'),50);
  assert.equal(equivalentResistance([0,100],'parallel'),0);
  assert.equal(equivalentResistance([1e-300,1e-300],'parallel'),5e-301);
  assert.throws(()=>equivalentResistance([100,-1],'series'));
  assert.throws(()=>parseResistanceList('100; invalid'));
  assert.throws(()=>parseResistanceList(''));
  assert.throws(()=>equivalentResistance([1e308,1e308],'series'));
});
test('unloaded voltage divider and overflow-safe ratio',()=>{
  assert.deepEqual(voltageDivider(5,10000,10000),{voltage:2.5,ratio:0.5});
  assert.equal(voltageDivider(12,2,1).voltage,4);
  assert.equal(voltageDivider(5,1e308,1e308).voltage,2.5);
  assert.throws(()=>voltageDivider(5,0,10));
  assert.throws(()=>voltageDivider(31,1,1));
});
test('four/five band resistor decoder allows fractional multipliers and exact tolerance rules',()=>{
  assert.deepEqual(decodeResistorBands(['brown','black','red','gold']),{ohms:1000,tolerance:5,min:950,max:1050});
  assert.deepEqual(decodeResistorBands(['brown','black','black','red','brown']),{ohms:10000,tolerance:1,min:9900,max:10100});
  const result=decodeResistorBands(['yellow','violet','gold','silver']);
  assert.ok(Math.abs(result.ohms-4.7)<1e-12);
  assert.equal(result.tolerance,10);
  assert.throws(()=>decodeResistorBands(['black','black','red','gold']));
  assert.throws(()=>decodeResistorBands(['brown','white','none','gold']));
  assert.throws(()=>decodeResistorBands(['brown','white','red','black']));
});
