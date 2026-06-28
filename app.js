const hasDocument = typeof document !== 'undefined';
const $ = (id) => document.getElementById(id);
const state = {
  history: hasDocument ? JSON.parse(localStorage.getItem('calc_history') || '[]') : [],
  locale: hasDocument ? localStorage.getItem('calc_locale') || 'ru-RU' : 'ru-RU',
  theme: hasDocument ? localStorage.getItem('calc_theme') || 'light' : 'light',
  angle: hasDocument ? localStorage.getItem('calc_angle') || 'rad' : 'rad',
  mode: 'basic'
};

const functionMap = {
  sin: { arity: 1, apply: (a, ctx) => Math.sin(ctx.angle === 'deg' ? a * Math.PI / 180 : a) },
  cos: { arity: 1, apply: (a, ctx) => Math.cos(ctx.angle === 'deg' ? a * Math.PI / 180 : a) },
  tan: { arity: 1, apply: (a, ctx) => Math.tan(ctx.angle === 'deg' ? a * Math.PI / 180 : a) },
  sqrt: { arity: 1, apply: Math.sqrt },
  log: { arity: 1, apply: Math.log10 },
  ln: { arity: 1, apply: Math.log },
  abs: { arity: 1, apply: Math.abs }
};

const unitFactors = {
  mm: { factor: 0.001, label: 'm', group: 'distance' },
  cm: { factor: 0.01, label: 'm', group: 'distance' },
  m: { factor: 1, label: 'm', group: 'distance' },
  km: { factor: 1000, label: 'm', group: 'distance' },
  cm2: { factor: 0.0001, label: 'm²', group: 'area' },
  m2: { factor: 1, label: 'm²', group: 'area' },
  km2: { factor: 1000000, label: 'm²', group: 'area' },
  ml: { factor: 0.001, label: 'l', group: 'volume' },
  l: { factor: 1, label: 'l', group: 'volume' },
  m3: { factor: 1000, label: 'l', group: 'volume' },
  mg: { factor: 0.001, label: 'g', group: 'weight' },
  g: { factor: 1, label: 'g', group: 'weight' },
  kg: { factor: 1000, label: 'g', group: 'weight' },
  s: { factor: 1, label: 's', group: 'time' },
  min: { factor: 60, label: 's', group: 'time' },
  h: { factor: 3600, label: 's', group: 'time' },
  'm/s': { factor: 1, label: 'm/s', group: 'speed' },
  'km/h': { factor: 1000 / 3600, label: 'm/s', group: 'speed' }
};

const unitConverters = {
  c: { label: '°C', group: 'temperature', toBase: v => v, fromBase: v => v },
  f: { label: '°C', group: 'temperature', toBase: v => (v - 32) * 5 / 9, fromBase: v => v },
  k: { label: '°C', group: 'temperature', toBase: v => v - 273.15, fromBase: v => v }
};

const operators = {
  '+': { precedence: 1, associativity: 'left', apply: (a, b) => a + b },
  '-': { precedence: 1, associativity: 'left', apply: (a, b) => a - b },
  '*': { precedence: 2, associativity: 'left', apply: (a, b) => a * b },
  '/': { precedence: 2, associativity: 'left', apply: (a, b) => a / b },
  '^': { precedence: 3, associativity: 'right', apply: (a, b) => a ** b },
  'u-': { precedence: 4, associativity: 'right', unary: true, apply: a => -a },
  'u+': { precedence: 4, associativity: 'right', unary: true, apply: a => a }
};

function clampPrecision(n){
  if (!Number.isFinite(n)) throw new Error('Результат не является конечным числом.');
  const rounded = Number.parseFloat(Number(n).toPrecision(14));
  return Object.is(rounded, -0) ? 0 : rounded;
}
function fmt(n){ return new Intl.NumberFormat(state.locale, { maximumFractionDigits: 12 }).format(clampPrecision(n)); }
function saveHistory(){ localStorage.setItem('calc_history', JSON.stringify(state.history.slice(0, 30))); }
function escapeHtml(value){ return String(value).replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char])); }
function renderHistory(){ $('history').innerHTML = state.history.map(h => `<li><strong>${escapeHtml(h.expr)}</strong><span>${escapeHtml(h.result)}</span></li>`).join(''); }

function parseLocaleInput(expr){
  const normalized = expr.trim().replace(/,/g, '.').replace(/[×х]/gi, '*').replace(/[÷:]/g, '/').replace(/[−–—]/g, '-').replace(/²/g, '2').replace(/³/g, '3').replace(/\s+/g, ' ');
  const notes = [];
  if (/,/.test(expr)) notes.push('Запятые заменены на точки.');
  if (normalized !== expr.trim()) notes.push('Символы операций нормализованы.');
  return { expr: normalized, notes };
}
function convertPercentOf(expr, steps){ return expr.replace(/(\d+(?:\.\d+)?)%\s*(?:от|of)\s*(\d+(?:\.\d+)?)/gi, (_, p, b) => { steps.push(`${p}% от ${b} = ${clampPrecision(Number(p) / 100 * Number(b))}`); return `((${p})/100*(${b}))`; }); }
function convertStandalonePercent(expr, steps){ return expr.replace(/(\d+(?:\.\d+)?)%/g, (_, p) => { steps.push(`${p}% = ${Number(p) / 100}`); return `((${p})/100)`; }); }
function convertRoots(expr, steps){ return expr.replace(/√\s*\(([^()]+)\)/g, (_, v) => { steps.push(`√(${v}) = sqrt(${v})`); return `sqrt(${v})`; }).replace(/√\s*(\d+(?:\.\d+)?)/g, (_, v) => { steps.push(`√${v} = sqrt(${v})`); return `sqrt(${v})`; }); }
function convertUnits(expr, steps){
  const used = new Set();
  const pattern = /(\d+(?:\.\d+)?)\s*(km\/h|m\/s|cm2|km2|m2|m3|mm|cm|km|m|ml|l|mg|kg|g|min|h|s|°?c|°?f|k)\b/gi;
  const js = expr.replace(pattern, (_, value, rawUnit) => {
    const unit = rawUnit.toLowerCase().replace('°', '');
    const meta = unitFactors[unit] || unitConverters[unit];
    used.add(meta.group);
    const converted = meta.toBase ? meta.toBase(Number(value)) : Number(value) * meta.factor;
    steps.push(`${value} ${rawUnit} = ${clampPrecision(converted)} ${meta.label}`);
    return `(${converted})`;
  });
  if (used.size > 1) throw new Error('Нельзя смешивать разные типы единиц в одном выражении.');
  const group = [...used][0];
  if (!group) return { js, unitLabel: '' };
  const unitLabel = group === 'temperature' ? '°C' : Object.values(unitFactors).find(unit => unit.group === group).label;
  return { js, unitLabel };
}
function prepareExpression(expr){ const steps = []; let prepared = convertPercentOf(expr, steps); prepared = convertRoots(prepared, steps); prepared = convertStandalonePercent(prepared, steps); const unitConversion = convertUnits(prepared, steps); return { prepared: unitConversion.js, steps, unitLabel: unitConversion.unitLabel }; }

function tokenize(expr){
  const tokens = []; let i = 0;
  while (i < expr.length) {
    const char = expr[i];
    if (/\s/.test(char)) { i++; continue; }
    const number = expr.slice(i).match(/^\d+(?:\.\d+)?/);
    if (number) { tokens.push({ type: 'number', value: Number(number[0]), raw: number[0] }); i += number[0].length; continue; }
    const name = expr.slice(i).match(/^[a-zπ]+/i);
    if (name) { tokens.push({ type: 'name', value: name[0].toLowerCase() }); i += name[0].length; continue; }
    if ('+-*/^()'.includes(char)) { tokens.push({ type: char === '(' || char === ')' ? 'paren' : 'operator', value: char }); i++; continue; }
    throw new Error(`Недопустимый символ: ${char}`);
  }
  return addImplicitMultiplication(tokens);
}
function addImplicitMultiplication(tokens){
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const prev = out[out.length - 1], cur = tokens[i];
    if (prev && (prev.type === 'number' || prev.value === ')' || ['pi', 'π', 'e', 'x'].includes(prev.value)) && (cur.type === 'number' || cur.value === '(' || cur.type === 'name')) {
      if (!(cur.type === 'name' && functionMap[cur.value])) out.push({ type: 'operator', value: '*' });
    }
    out.push(cur);
  }
  return out;
}
function toRpn(tokens, allowX = false){
  const output = [], stack = []; let prev;
  for (const token of tokens) {
    if (token.type === 'number') output.push(token);
    else if (token.type === 'name') {
      if (token.value === 'pi' || token.value === 'π') output.push({ type: 'number', value: Math.PI, raw: 'π' });
      else if (token.value === 'e') output.push({ type: 'number', value: Math.E, raw: 'e' });
      else if (allowX && token.value === 'x') output.push({ type: 'variable', value: 'x' });
      else if (functionMap[token.value]) stack.push({ type: 'function', value: token.value });
      else throw new Error(`Неизвестная функция или переменная: ${token.value}`);
    } else if (token.type === 'operator') {
      const opKey = (token.value === '-' || token.value === '+') && (!prev || prev.type === 'operator' || prev.value === '(') ? `u${token.value}` : token.value;
      const op = operators[opKey];
      while (stack.length) {
        const top = stack[stack.length - 1];
        if (top.type !== 'operator') break;
        const topOp = operators[top.value];
        if ((op.associativity === 'left' && op.precedence <= topOp.precedence) || (op.associativity === 'right' && op.precedence < topOp.precedence)) output.push(stack.pop()); else break;
      }
      stack.push({ type: 'operator', value: opKey });
    } else if (token.value === '(') stack.push(token);
    else if (token.value === ')') {
      while (stack.length && stack[stack.length - 1].value !== '(') output.push(stack.pop());
      if (!stack.length) throw new Error('Несбалансированные скобки.');
      stack.pop();
      if (stack.length && stack[stack.length - 1].type === 'function') output.push(stack.pop());
    }
    prev = token;
  }
  while (stack.length) {
    const token = stack.pop();
    if (token.value === '(' || token.value === ')') throw new Error('Несбалансированные скобки.');
    output.push(token);
  }
  return output;
}
function evalRpn(rpn, ctx = {}){
  const stack = [], steps = [];
  for (const token of rpn) {
    if (token.type === 'number') stack.push(token.value);
    else if (token.type === 'variable') stack.push(ctx.x);
    else if (token.type === 'operator') {
      const op = operators[token.value];
      if (op.unary) { if (!stack.length) throw new Error('Некорректное выражение.'); stack.push(clampPrecision(op.apply(stack.pop()))); continue; }
      const b = stack.pop(), a = stack.pop();
      if (a === undefined || b === undefined) throw new Error('Некорректное выражение.');
      if (token.value === '/' && b === 0) throw new Error('Деление на ноль.');
      const value = clampPrecision(op.apply(a, b));
      steps.push(`${fmt(a)} ${token.value} ${fmt(b)} = ${fmt(value)}`);
      stack.push(value);
    } else if (token.type === 'function') {
      const arg = stack.pop(); if (arg === undefined) throw new Error('Некорректный аргумент функции.');
      const value = clampPrecision(functionMap[token.value].apply(arg, ctx));
      steps.push(`${token.value}(${fmt(arg)}${['sin','cos','tan'].includes(token.value) ? ` ${ctx.angle || state.angle}` : ''}) = ${fmt(value)}`);
      stack.push(value);
    }
  }
  if (stack.length !== 1) throw new Error('Некорректное выражение.');
  return { value: stack[0], steps };
}
function evaluatePrepared(prepared, options = {}){ return evalRpn(toRpn(tokenize(prepared), options.allowX), { angle: options.angle || state.angle, x: options.x }); }
function toEvaluable(expr){ const { prepared, steps, unitLabel } = prepareExpression(expr); return { prepared, steps, unitLabel }; }
function evaluateMathExpression(expr, options = {}){ const converted = toEvaluable(expr); const evaluated = evaluatePrepared(converted.prepared, options); return { result: evaluated.value, steps: [...converted.steps, ...evaluated.steps], unitLabel: converted.unitLabel }; }
function solveLinearEquation(expr){
  const parts = expr.split('=');
  if (parts.length !== 2) throw new Error('Уравнение должно содержать один знак =.');
  if (!/x/i.test(expr)) throw new Error('Для уравнения укажите переменную x.');
  const left = toEvaluable(parts[0]), right = toEvaluable(parts[1]);
  if (left.unitLabel || right.unitLabel) throw new Error('Уравнения с единицами пока не поддерживаются.');
  const f0 = evaluatePrepared(left.prepared, { allowX: true, x: 0 }).value - evaluatePrepared(right.prepared, { allowX: true, x: 0 }).value;
  const f1 = evaluatePrepared(left.prepared, { allowX: true, x: 1 }).value - evaluatePrepared(right.prepared, { allowX: true, x: 1 }).value;
  const a = clampPrecision(f1 - f0);
  if (Math.abs(a) < Number.EPSILON) throw new Error(Math.abs(f0) < Number.EPSILON ? 'Бесконечно много решений.' : 'Нет решения.');
  const x = clampPrecision(-f0 / a);
  return { result: x, steps: [...left.steps, ...right.steps, `Приведение к ax + b = 0: a = ${a}, b = ${f0}`, `x = -b / a = ${x}`] };
}
function buildExplanation(raw, normalized, steps, result){ const lines = ['🧮 Ход решения:']; if (raw.trim() !== normalized) lines.push(`Ввод: ${raw.trim() || '—'}`); lines.push(`Формула: ${normalized}`); if (steps.length) lines.push(...steps); lines.push(`Итог: ${result}`); return lines.join('\n'); }
function calculate(raw, options = {}){
  if (!raw.trim()) throw new Error('Введите выражение.');
  const { expr, notes } = parseLocaleInput(raw);
  const solved = expr.includes('=') ? solveLinearEquation(expr) : evaluateMathExpression(expr, options);
  const rendered = `${expr.includes('=') ? 'x = ' : ''}${fmt(solved.result)}${solved.unitLabel ? ` ${solved.unitLabel}` : ''}`;
  return { rendered, explanation: [...notes, buildExplanation(raw, expr, solved.steps, rendered)].filter(Boolean).join('\n'), result: solved.result, unitLabel: solved.unitLabel || '' };
}

if (hasDocument) {
  function evaluate(){
    $('error').textContent = '';
    try {
      const raw = $('expr').value;
      const calculated = calculate(raw, { angle: state.angle });
      $('result').textContent = `📌 Результат: ${calculated.rendered}`;
      $('result').animate([{transform:'scale(1)'},{transform:'scale(1.04)'},{transform:'scale(1)'}],{duration:260,easing:'ease-out'});
      $('explain').textContent = calculated.explanation;
      state.history.unshift({expr: raw, result: calculated.rendered});
      saveHistory(); renderHistory();
    } catch (e){ $('error').textContent = `Ошибка: ${e.message}`; }
  }
  function setMode(mode){ state.mode = mode; $('scientificPanel').classList.toggle('hidden', mode !== 'scientific'); $('financePanel').classList.toggle('hidden', mode !== 'finance'); $('householdPanel').classList.toggle('hidden', mode !== 'household'); localStorage.setItem('calc_mode', mode); }
  function fillSci(){ const keys = ['sin(', 'cos(', 'tan(', 'sqrt(', 'log(', 'ln(', 'abs(', 'π', 'e', '^', '√', '%']; $('sciButtons').innerHTML = keys.map(k => `<button data-k="${k}">${k}</button>`).join(''); $('sciButtons').onclick = (e)=>{ if (e.target.dataset.k) $('expr').value += e.target.dataset.k; }; }
  function clearAll(){ $('expr').value=''; $('result').textContent='📌 Результат: —'; $('explain').textContent=''; $('error').textContent=''; }
  $('evalBtn').onclick = evaluate;
  $('clearBtn').onclick = clearAll;
  $('mode').onchange = (e)=> setMode(e.target.value);
  $('locale').value = state.locale;
  $('locale').onchange = (e)=>{ state.locale = e.target.value; localStorage.setItem('calc_locale', state.locale); };
  $('angleMode').value = state.angle;
  $('angleMode').onchange = (e)=>{ state.angle = e.target.value; localStorage.setItem('calc_angle', state.angle); };
  $('themeBtn').onclick = ()=>{ state.theme = state.theme === 'dark' ? 'light':'dark'; document.documentElement.classList.toggle('dark', state.theme==='dark'); localStorage.setItem('calc_theme', state.theme); };
  $('calcButtons').onclick = (e)=>{ const key = e.target.dataset.k; if (!key) return; if (key === '=') return evaluate(); if (key === 'C') return clearAll(); $('expr').value += key; $('expr').focus(); };
  $('expr').addEventListener('keydown', (e)=>{ if (e.key === 'Enter') evaluate(); });
  $('shareBtn').onclick = async ()=>{ const url = new URL(location.href); url.searchParams.set('expr', $('expr').value); url.searchParams.set('locale', state.locale); url.searchParams.set('mode', state.mode); url.searchParams.set('angle', state.angle); url.searchParams.set('theme', state.theme); url.searchParams.set('auto', '1'); await navigator.clipboard.writeText(url.toString()); alert('Ссылка скопирована в буфер обмена'); };
  $('exportBtn').onclick = ()=>{ const csv = 'expr,result\n' + state.history.map(h => `${JSON.stringify(h.expr)},${JSON.stringify(h.result)}`).join('\n'); const blob = new Blob([csv], {type:'text/csv'}); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'calculator-history.csv'; a.click(); URL.revokeObjectURL(a.href); };
  $('loanCalc').onclick = ()=>{ const P = Number($('loanAmount').value), annual = Number($('loanRate').value)/100, n = Number($('loanMonths').value); const r = annual/12; if (!P || !n) return $('loanResult').textContent = 'Введите корректные параметры.'; const pay = r === 0 ? P/n : (P*r)/(1-Math.pow(1+r,-n)); $('loanResult').textContent = `📌 Платёж: ${fmt(pay)} / мес`; };
  $('vatCalc').onclick = ()=>{ const base = Number($('vatBase').value), rate = Number($('vatRate').value)/100; $('vatResult').textContent = `📌 С НДС: ${fmt(base*(1+rate))}`; };
  let deferredInstallPrompt;
  window.addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); deferredInstallPrompt = event; $('installBtn').hidden = false; });
  $('installBtn').onclick = async () => { if (!deferredInstallPrompt) return; deferredInstallPrompt.prompt(); await deferredInstallPrompt.userChoice; deferredInstallPrompt = null; $('installBtn').hidden = true; };
  (function init(){
    const params = new URLSearchParams(location.search);
    state.locale = params.get('locale') || state.locale; state.angle = params.get('angle') || state.angle; state.theme = params.get('theme') || state.theme; state.mode = params.get('mode') || localStorage.getItem('calc_mode') || state.mode;
    document.documentElement.classList.toggle('dark', state.theme==='dark'); $('locale').value = state.locale; $('angleMode').value = state.angle; $('mode').value = state.mode; renderHistory(); fillSci(); setMode(state.mode);
    const qExpr = params.get('expr'); if (qExpr) $('expr').value = qExpr; if (qExpr && params.get('auto') === '1') evaluate();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
  })();
}

if (typeof module !== 'undefined') module.exports = { calculate, parseLocaleInput, evaluateMathExpression, solveLinearEquation, state, unitFactors };
