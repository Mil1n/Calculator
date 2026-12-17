import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, compileGraph, notebookResults, state } from '../app.js';

state.locale = 'en-US';
const value = (text, options) => calculate(text, options).result;

test('all 1771 multisets of three integer roots from -10 to 10', () => {
  for (let a = -10; a <= 10; a++) {
    for (let b = a; b <= 10; b++) {
      for (let c = b; c <= 10; c++) {
        const input = [a, b, c].map(n => '(x - ' + n + ')').join('') + ' = 0';
        const expected = [...new Set([a, b, c])];
        const actual = value(input);
        assert.equal(actual.length, expected.length, input);
        expected.forEach((root, i) => assert.ok(Math.abs(root - actual[i]) < 1e-10, input + ' → ' + actual));
      }
    }
  }
});

test('one real root, mixed degrees, decimal and variable coefficients', () => {
  assert.equal(calculate('x³ = 8').rendered, 'x = 2');
  assert.equal(calculate('x^3 = -8').rendered, 'x = -2');
  assert.equal(calculate('x³ + x = 0').rendered, 'x = 0');
  assert.equal(calculate('0.001x³ = 0.008').rendered, 'x = 2');
  assert.equal(calculate('x² - 2x = 3').rendered, 'x₁ = -1; x₂ = 3');
  assert.deepEqual(value('x * (x - 3) = -2'), [1, 2]);
  assert.equal(value('a*x + 1 = 7', { variables: { a: 2 } }), 3);
  assert.throws(() => value('0.1x + 0.2x = 0.3x'), /Бесконечно/);
  assert.throws(() => value('x + 2 = x'), /Нет решения/);
  assert.throws(() => value('x^4 = 16'), /степени/);
  assert.throws(() => value('sin(x) = 0'), /полином/);
  assert.throws(() => value('1/x = 2'), /знаменателе/);
  assert.throws(() => value('2^x = 1'), /показателе/);
  assert.match(calculate('x² = 2').explanation, /дискриминант/);
});

test('short decimals, very small and large results, division by zero, negative powers', () => {
  assert.equal(value('0,3 - 0,1 - 0,2'), 0);
  assert.equal(value('0.1*0.2 - 0.02'), 0);
  assert.equal(value('1e-8 + 1e-9'), 1.1e-8);
  assert.equal(calculate('1/1e14').rendered, '1E-14');
  assert.equal(calculate('9007199254740991').rendered, '9,007,199,254,740,991');
  assert.equal(value('9007199254740990 + 1 - 9007199254740990'), 1);
  assert.equal(value('2^3^2'), 512);
  assert.equal(value('-2^-2'), -.25);
  assert.throws(() => value('1 / (0.3 - 0.1 - 0.2)'), /ноль/);
  assert.throws(() => value('1e309'), /большое/);
  assert.throws(() => value('10^400'), /конечных/);
  assert.throws(() => value('1.2.3'));
  assert.throws(() => value('1 2'));
});

test('scientific keyboard, angles, combinations and arrangements', () => {
  assert.equal(value('0!'), 1);
  assert.equal(value('(2+3)!'), 120);
  assert.equal(value('comb(10; 3)'), 120);
  assert.equal(value('comb(5,2)'), 10);
  assert.equal(value('perm(10; 3)'), 720);
  assert.equal(value('√(4+√25) + cbrt(8)'), 5);
  assert.equal(value('asin(1)', { angle: 'deg' }), 90);
  assert.equal(value('2sin(90)', { angle: 'deg' }), 2);
  assert.equal(value('cos(90)', { angle: 'deg' }), 0);
  assert.equal(value('sin(π)'), 0);
  assert.throws(() => value('tan(90)', { angle: 'deg' }), /не определён/);
  for (const text of ['171!', '(-1)!', '3.5!', 'comb(2;3)', 'perm(3)', 'comb(6;3;2)', 'sqrt(-1)']) {
    assert.throws(() => value(text), Error, text);
  }
});

test('percentages, conversions and input safety', () => {
  assert.equal(value('15% от 320 + √144'), 60);
  assert.equal(value('-40 F to C'), -40);
  assert.equal(value('1 км + 500 м в км'), 1.5);
  assert.equal(value('1 m² + 100 cm²'), 1.01);
  assert.throws(() => value('1 kg to m'));
  assert.throws(() => value('constructor(1)'));
  assert.throws(() => value('__proto__ = 1'));
  assert.throws(() => value('1+'.repeat(300) + '1'), /длинная/);
});

test('notebook recomputes in order without changing calculator variables', () => {
  const variables = { a: 2 };
  const lines = ['a = 150', 'b = 10% от a', 'a + b', 'ans * 2', '', 'unknown', 'a'];
  const run = () => notebookResults(lines, { variables });
  assert.deepEqual(run().slice(0, 4).map(row => row.result), [150, 15, 165, 330]);
  lines[0] = 'a = 200';
  assert.equal(run()[3].result, 440);
  assert.deepEqual(variables, { a: 2 });
  assert.equal(run()[4], null);
  assert.match(run()[5].error, /Неизвестная/);
  assert.equal(run()[6].result, 200);
  assert.throws(() => value('missing + 1'));
});

test('graphs use the same grammar, break at domain gaps and refuse assignments', () => {
  assert.equal(compileGraph('y = x² + 2x')(3), 15);
  assert.equal(compileGraph('f(x)=a*sin(x)', { variables: { a: 3 }, angle: 'deg' })(90), 3);
  assert.ok(Number.isNaN(compileGraph('1/x')(0)));
  assert.ok(Number.isNaN(compileGraph('√x')(-1)));
  for (const text of ['a=2', 'x=2', 'z*x', '1 kg + x', 'alert(x)']) assert.throws(() => compileGraph(text));
});
