import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../src/math.js';
import { finance } from '../src/finance.js';
import { addHistory, buildHistoryCsv, toggleFavorite } from '../src/history.js';
import { fillTemplate, parameters, importTemplatesData, defaults } from '../src/templates.js';

test('named template fields are reused and only accept numbers', () => {
  const expr = '{цена} - {скидка}% от {цена}';
  assert.deepEqual(parameters(expr), ['цена', 'скидка']);
  assert.equal(calculate(fillTemplate(expr, { цена: '1200', скидка: '12,5' })).result, 1050);
  assert.equal(calculate(fillTemplate('{a}^2', { a: '-3' })).result, 9);
  assert.throws(() => fillTemplate(expr, { цена: 12 }));
  assert.throws(() => fillTemplate('{a}', { a: '1+2' }));
  assert.throws(() => parameters('{x'));
  assert.throws(() => importTemplatesData('{"name":"Test"}'));
  assert.throws(() => importTemplatesData('[{"name":"name","expr":"{x"}]'));
  for (const t of defaults) {
    const values = Object.fromEntries(parameters(t.expr).map(k => [k, 2]));
    assert.ok(calculate(fillTemplate(t.expr, values)).rendered);
  }
});

test('history has a limit, favorites survive eviction and CSV doubles quotes', () => {
  const history = [], favorites = [];
  toggleFavorite(favorites, '1');
  for (let n = 1; n <= 35; n++) addHistory(history, String(n), String(n));
  assert.equal(history.length, 30);
  assert.equal(history[0].expr, '35');
  assert.equal(history.at(-1).expr, '6');
  assert.deepEqual(favorites, ['1']);
  toggleFavorite(favorites, '1');
  assert.deepEqual(favorites, []);
  assert.equal(buildHistoryCsv([{ expr: '"foo"', result: '2' }]).split('\n')[1], '"""foo""","2",""');
});

test('finance covers a zero rate, annuity, monthly interest, VAT and invalid terms', () => {
  assert.deepEqual(Object.values(finance('loan', 1200, 0, 12)), [100, 1200, 0]);
  assert.equal(Object.values(finance('loan', 100000, 12, 12))[0].toFixed(2), '8884.88');
  assert.equal(Object.values(finance('deposit', 1000, 12, 12))[1].toFixed(2), '126.83');
  assert.deepEqual(Object.values(finance('vat', 100, 20)), [120, 20]);
  assert.throws(() => finance('deposit', 100, -1, 12));
  assert.throws(() => finance('loan', 1, 0, 1.5));
  assert.throws(() => finance('loan', 1, 0, 0));
});

test('notebook transfer preserves lines and spreadsheet export uses text for formulas', async () => {
  const { buildNotebookCsv, parseNotebookText, csvField } = await import('../src/history.js');
  assert.deepEqual(parseNotebookText('\uFEFFa=1\r\na*2\n'), ['a=1','a*2','']);
  assert.throws(() => parseNotebookText('x'.repeat(4097)), RangeError);
  assert.throws(() => parseNotebookText('x\n'.repeat(201)), RangeError);
  assert.equal(csvField('=1+1'), '"\'=1+1"');
  assert.equal(csvField('  @SUM(1)'), '"\'  @SUM(1)"');
  assert.match(buildNotebookCsv(['a=1','a*2'],[{ rendered:'1' },{rendered:'2'}]), /"2","a\*2","2",""/);
});

test('notebook function table evaluates local assignments using the safe parser', async () => {
 const { notebookFunction }=await import('../src/math.js');
 const rows=notebookFunction(['a=2','b=a+1'],'a*x+b',0,2,3);
 assert.deepEqual(rows,[{x:0,y:3},{x:1,y:5},{x:2,y:7}]);
 assert.ok(Number.isNaN(notebookFunction([],'1/x',-1,1,3)[1].y));
 assert.throws(()=>notebookFunction([],'alert(x)',0,1,3));
 assert.throws(()=>notebookFunction([],'x',0,1,102));
});
