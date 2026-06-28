const assert = require('node:assert/strict');
const { calculate, state } = require('../app.js');

function approx(actual, expected, epsilon = 1e-10) {
  assert.ok(Math.abs(actual - expected) < epsilon, `${actual} is not close to ${expected}`);
}

state.locale = 'en-US';
state.angle = 'rad';

assert.equal(calculate('15% от 320').rendered, '48');
assert.equal(calculate('√144').rendered, '12');
assert.equal(calculate('10 km + 500 m').rendered, '10,500 m');
assert.equal(calculate('2x + 3 = 7').rendered, 'x = 2');
assert.equal(calculate('0.1 + 0.2').rendered, '0.3');
assert.equal(calculate('2(3 + 4)').rendered, '14');
assert.equal(calculate('1 l + 500 ml').rendered, '1.5 l');
assert.equal(calculate('36 km/h').rendered, '10 m/s');
assert.equal(calculate('32 F').rendered, '0 °C');

state.angle = 'deg';
approx(calculate('sin(30)', { angle: 'deg' }).result, 0.5);

assert.throws(() => calculate('1 kg + 1 m'), /Нельзя смешивать/);
assert.throws(() => calculate('alert(1)'), /Неизвестная функция/);

console.log('calculator tests passed');
