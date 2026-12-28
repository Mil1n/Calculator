import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORKBOOK_STORAGE_KEY, WORKBOOK_LIMITS, emptyWorkbooks, newWorkbook,
  validateWorkbooks, mergeWorkbooks, workbookResults, workbookGraph,
  buildWorkbookCsv, copyLegacyWorkbook, loadWorkbooks
} from '../src/studio-workbooks.js';

const book = (rows, graph = null, name = 'Тест') => ({
  ...newWorkbook(name), rows: rows.map(value => typeof value === 'string' ? { formula: value, comment: '' } : value), graph
});
const bundle = (...books) => ({ version: 1, activeId: books[0].id, books });

test('linked formulas are isolated inside one workbook; ans is local', () => {
  const first = book(['a=150', 'a*2', 'ans+1', '1/0', 'ans+1']);
  const other = book(['a+1', 'ans+1']);
  const result = workbookResults(first, { variables: { a: 1000, ans: 999 } });
  assert.equal(result[1].result, 300);
  assert.equal(result[2].result, 301);
  assert.match(result[3].error, /ноль/);
  assert.equal(result[4].result, 302);
  for (const row of workbookResults(other, { variables: {a: 1000, ans: 999} })) assert.ok(row.error);
});

test('graph supports workbook variables, domain gaps, and degree mode', () => {
  const b = book(['a=2'], { expression: 'a/x', start: -2, end: 2 });
  const result = workbookGraph(b, {}, 5);
  assert.deepEqual(result.map(p => p.x), [-2,-1,0,1,2]);
  assert.equal(result[0].y, -1);
  assert.ok(Number.isNaN(result[2].y));
  assert.equal(result.at(-1).y, 1);
  const sine = book(['a=2'], { expression: 'a*sin(x)', start: 0, end: 90 });
  assert.equal(workbookGraph(sine, {angle:'deg'}, 3).at(-1).y, 2);
});

test('CSV preserves comment and protects formula-like fields for spreadsheets', () => {
  const b = book([{ formula: 'a=2', comment: '=SUM(1,2)' }, { formula:'a*3', comment:'заметка, "цитата"' }]);
  const csv = buildWorkbookCsv(b);
  assert.match(csv, /line,expression,comment,result,error/);
  assert.ok(csv.includes('"\'=SUM(1,2)"'));
  assert.ok(csv.includes('"заметка, ""цитата"""'));
  assert.ok(csv.includes('"6"'));
});

test('JSON import validates schema, unique IDs, range and bounds; ignores unknown fields', () => {
  const b = book(['a=2'], {expression:'a*x',start:-2,end:2});
  const data = bundle(b);
  const parsed = validateWorkbooks(JSON.stringify({...data,evil:'ignored',books:[{...b,other:'ignored'}]}));
  assert.deepEqual(parsed,data);
  assert.throws(() => validateWorkbooks({...data,version:2}),/формат/);
  assert.throws(() => validateWorkbooks(bundle(b,b)),/ID/);
  assert.throws(() => validateWorkbooks(bundle({...b,graph:{expression:'x',start:2,end:1}})), /диапазон/);
  assert.throws(() => validateWorkbooks(bundle({...b,rows:[{formula:'x'.repeat(WORKBOOK_LIMITS.formula+1),comment:''}]})),/формула/);
  assert.throws(() => validateWorkbooks(bundle({...b,rows:[]})),/строк/);
  assert.throws(() => validateWorkbooks('ж'.repeat(WORKBOOK_LIMITS.file / 2 + 1)), /большой/);
});

test('importing a duplicate is additive, IDs are regenerated, source unchanged', () => {
  const first=book(['a=10'],null,'Одинаковое имя'), second={...first,rows:[{formula:'a=20',comment:'import'}]};
  const existing=bundle(first);
  const merged=mergeWorkbooks(existing,bundle(second));
  assert.equal(merged.books.length,2);
  assert.notEqual(merged.books[0].id,merged.books[1].id);
  assert.equal(merged.books[0].rows[0].formula,'a=10');
  assert.equal(merged.books[1].rows[0].formula,'a=20');
  assert.equal(existing.books.length,1);
});

test('local storage reads the dedicated namespace only; legacy copied only explicitly, untouched', () => {
  const legacy=JSON.stringify(['a=2','a*3']);
  const data=emptyWorkbooks();
  const map=new Map([['calc_notebook',legacy],[WORKBOOK_STORAGE_KEY,JSON.stringify(data)]]);
  const seen=[];
  const storage={getItem(key){seen.push(key);return map.get(key)??null;}};
  assert.deepEqual(loadWorkbooks(storage).data,data);
  assert.deepEqual(seen,[WORKBOOK_STORAGE_KEY]);
  const merged=copyLegacyWorkbook(storage,data);
  assert.equal(merged.books.length,2);
  assert.equal(merged.books[1].rows[1].formula,'a*3');
  assert.equal(map.get('calc_notebook'),legacy);
  map.set(WORKBOOK_STORAGE_KEY,'{broken');
  const corrupt=loadWorkbooks(storage);
  assert.equal(corrupt.persistent,false);
  assert.match(corrupt.error,/повреждена/);
  assert.equal(map.get(WORKBOOK_STORAGE_KEY),'{broken');
});
