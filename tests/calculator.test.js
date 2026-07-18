const assert = require('node:assert/strict');
const { calculate, state, buildHistoryCsv, buildHistoryJson, serializeTemplates, importTemplatesData, validateExpressionPreview } = require('../app.js');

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
assert.equal(calculate('10 km + 500 m to km').rendered, '10.5 km');
assert.equal(calculate('1 mile to km').rendered, '1.609344 km');
assert.equal(calculate('1 lb to kg').rendered, '0.45359237 kg');
assert.equal(calculate('212 F to c').rendered, '100 °C');
assert.equal(calculate('x^2 - 5x + 6 = 0').rendered, 'x₁ = 2; x₂ = 3');

state.angle = 'deg';
approx(calculate('sin(30)', { angle: 'deg' }).result, 0.5);

assert.throws(() => calculate('1 kg + 1 m'), /Нельзя смешивать/);
assert.throws(() => calculate('alert(1)'), /Неизвестная функция/);
assert.throws(() => calculate('1 / 0'), /Деление на ноль/);
assert.throws(() => calculate('(1 + 2'), /Несбалансированные скобки/);
assert.throws(() => calculate('x^2 + 1 = 0'), /Нет действительных решений/);

const history = [{ expr: '1+1', result: '2', at: '2026-07-18T00:00:00.000Z' }];
assert.equal(buildHistoryCsv(history), 'expr,result,created_at\n\"1+1\",\"2\",\"2026-07-18T00:00:00.000Z\"');
assert.deepEqual(JSON.parse(buildHistoryJson(history)), history);
const templates = importTemplatesData(serializeTemplates([{ name: 'Test', expr: '2+2', category: 'Мои' }]));
assert.deepEqual(templates, [{ name: 'Test', expr: '2+2', category: 'Мои' }]);
assert.throws(() => importTemplatesData('[{\"name\":\"Broken\"}]'), /name и expr/);
assert.equal(validateExpressionPreview('(1 + 2').ok, false);
assert.equal(validateExpressionPreview('1,5 + 2').ok, true);

console.log('calculator tests passed');
