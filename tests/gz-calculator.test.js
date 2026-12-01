const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const GZCalculator = require('../gz-calculator.js');

test('round2 and roundTo10 utilities', () => {
  assert.equal(GZCalculator.round2(1.005), 1.01);
  assert.equal(GZCalculator.round2(4533.077), 4533.08);
  assert.equal(GZCalculator.roundTo10(7062.72), 7060);
  assert.equal(GZCalculator.roundTo10(1597.52), 1600);
  assert.equal(GZCalculator.roundTo10(10174.08), 10170);
  assert.equal(GZCalculator.roundTo10(11182.08), 11180);
  assert.equal(GZCalculator.roundTo10(2529.28), 2530);
});

test('able-bodied living wages 2018-2026 and PM modes', () => {
  const expected = {
    2018: 1762.00,
    2019: 1921.00,
    2020: 2102.00,
    2021: 2270.00,
    2022: 2481.00,
    2023: 2684.00,
    2024: 3028.00,
    2025: 3028.00,
    2026: 3328.00,
  };
  for (const [year, val] of Object.entries(expected)) {
    assert.equal(GZCalculator.getAbleLivingWage(`${year}-01-01`, 'actual'), val);
    assert.equal(GZCalculator.getAbleLivingWage(`${year}-01-01`, 'fixed2018'), 1762.00);
  }
});

test('vysluga scale for calendar and preferential service', () => {
  assert.equal(GZCalculator.getVyslugaPct(0), 0);
  assert.equal(GZCalculator.getVyslugaPct(3), 25);
  assert.equal(GZCalculator.getVyslugaPct(7), 30);
  assert.equal(GZCalculator.getVyslugaPct(13), 35); // 13 календарних років -> 35%
  assert.equal(GZCalculator.getVyslugaPct(17), 40);
  assert.equal(GZCalculator.getVyslugaPct(21), 45); // 21 пільговий рік (20-25) -> 45%
  assert.equal(GZCalculator.getVyslugaPct(25), 50);

  const calRes = GZCalculator.calculateGZ({
    date: '2026-01-01',
    vyslugaType: 'calendar',
    vyslugaYears: 13,
    opsPct: 50,
    premiaPct: 131,
  });
  assert.equal(calRes.vyslugaPct, 35);

  const prefRes = GZCalculator.calculateGZ({
    date: '2026-01-01',
    vyslugaType: 'preferential',
    vyslugaYears: 21,
    opsPct: 50,
    premiaPct: 131,
  });
  assert.equal(prefRes.vyslugaPct, 45);
});

test('MinJust Chief Engineer presets directory contains all expected dates', () => {
  const expectedPresets = [
    ['2019-03-05', 23.2, 39.0],
    ['2020-01-29', 36.1, 86.7],
    ['2021-01-01', 30.1, 4.1],
    ['2022-01-01', 50.9, 31.0],
    ['2023-01-01', 50.0, 94.0],
    ['2024-01-01', 50.0, 121.4],
    ['2025-01-01', 45.5, 352.4],
    ['2025-06-18', 50.0, 352.4],
    ['2026-01-01', 50.0, 131.0],
  ];
  assert.equal(GZCalculator.MINJUST_CHIEF_ENGINEER_PRESETS.length, expectedPresets.length);
  for (const [date, opsPct, premiaPct] of expectedPresets) {
    const p = GZCalculator.getPresetByDate(date);
    assert.ok(p, `Missing preset for ${date}`);
    assert.equal(p.opsPct, opsPct);
    assert.equal(p.premiaPct, premiaPct);
  }
});

test('control GZ calculations (coeffPos=3.36, coeffRank=0.76, vysluga=45%)', () => {
  const cases = [
    {
      date: '2020-01-29',
      pm: 2102,
      po: 7060.00,
      oz: 1600.00,
      vyslugaAmount: 3897.00,
      opsAmount: 4533.08,
      premiaAmount: 6121.02,
      totalGZ: 23211.10,
    },
    {
      date: '2023-01-01',
      pm: 2684,
      po: 9020.00,
      oz: 2040.00,
      vyslugaAmount: 4977.00,
      opsAmount: 8018.50,
      premiaAmount: 8478.80,
      totalGZ: 32534.30,
    },
    {
      date: '2025-06-18',
      pm: 3028,
      po: 10170.00,
      oz: 2300.00,
      vyslugaAmount: 5611.50,
      opsAmount: 9040.75,
      premiaAmount: 35839.08,
      totalGZ: 62961.33,
    },
    {
      date: '2026-01-01',
      pm: 3328,
      po: 11180.00,
      oz: 2530.00,
      vyslugaAmount: 6169.50,
      opsAmount: 9939.75,
      premiaAmount: 14645.80,
      totalGZ: 44465.05,
    },
  ];

  for (const c of cases) {
    const preset = GZCalculator.getPresetByDate(c.date);
    const res = GZCalculator.calculateGZ({
      date: c.date,
      pmMode: 'actual',
      coeffPos: 3.36,
      coeffRank: 0.76,
      vyslugaType: 'preferential',
      vyslugaYears: 21,
      opsPct: preset.opsPct,
      premiaPct: preset.premiaPct,
      limitOps50: true,
    });
    assert.equal(res.pm, c.pm, `${c.date} pm`);
    assert.equal(res.po, c.po, `${c.date} po`);
    assert.equal(res.oz, c.oz, `${c.date} oz`);
    assert.equal(res.vyslugaAmount, c.vyslugaAmount, `${c.date} vyslugaAmount`);
    assert.equal(res.opsAmount, c.opsAmount, `${c.date} opsAmount`);
    assert.equal(res.premiaAmount, c.premiaAmount, `${c.date} premiaAmount`);
    assert.equal(res.totalGZ, c.totalGZ, `${c.date} totalGZ`);
  }
});

test('OPS 50% cap toggle for 01.01.2022 (50.9%) and fixed 2018 PM mode', () => {
  const preset2022 = GZCalculator.getPresetByDate('2022-01-01');
  const capped = GZCalculator.calculateGZ({
    date: preset2022.date,
    pmMode: 'actual',
    coeffPos: 3.36,
    coeffRank: 0.76,
    vyslugaPct: 45,
    opsPct: preset2022.opsPct,
    premiaPct: preset2022.premiaPct,
    limitOps50: true,
  });
  assert.equal(capped.opsCapped, true);
  assert.equal(capped.effectiveOpsPct, 50.0);
  assert.match(capped.opsCapNote, /925\/5/);
  assert.match(capped.opsCapNote, /83264/);

  const uncapped = GZCalculator.calculateGZ({
    date: preset2022.date,
    pmMode: 'actual',
    coeffPos: 3.36,
    coeffRank: 0.76,
    vyslugaPct: 45,
    opsPct: preset2022.opsPct,
    premiaPct: preset2022.premiaPct,
    limitOps50: false,
  });
  assert.equal(uncapped.opsCapped, false);
  assert.equal(uncapped.effectiveOpsPct, 50.9);
  assert.ok(uncapped.totalGZ > capped.totalGZ);

  const fixed2018 = GZCalculator.calculateGZ({
    date: '2026-01-01',
    pmMode: 'fixed2018',
    coeffPos: 3.36,
    coeffRank: 0.76,
    vyslugaPct: 45,
    opsPct: 50.0,
    premiaPct: 131.0,
    limitOps50: true,
  });
  assert.equal(fixed2018.pm, 1762.00);
  assert.equal(fixed2018.po, 5920.00);
  assert.equal(fixed2018.oz, 1340.00);
});

test('index.html integrates GZCalculator and computes pension from GZ presets', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  const inlineCode = scripts[scripts.length - 1][1];

  const elems = new Map();
  const makeEl = (id) => ({
    id,
    value: '',
    checked: id === 'gzLimitOps50',
    innerHTML: '',
    innerText: '',
    textContent: '',
    children: [],
    dataset: {},
    style: {},
    classList: { add() {}, remove() {}, toggle() {} },
    appendChild(child) { this.children.push(child); },
    addEventListener() {},
    scrollIntoView() {},
    closest() { return null; },
  });
  const getEl = (id) => {
    if (!elems.has(id)) elems.set(id, makeEl(id));
    return elems.get(id);
  };

  let radioValues = {
    warStatus: 'none',
    baseBoost: '0',
    merit: '0',
    applyCap: 'no',
    applyMaxCap: 'no',
    gzPmMode: 'actual',
    gzVyslugaType: 'preferential',
  };

  const ctx = {
    console, Math, Number, Date, Object, Array, String, JSON, URL,
    encodeURIComponent, decodeURIComponent, btoa, atob, parseFloat, isNaN,
    alert: (m) => { throw new Error('ALERT: ' + m); },
    confirm: () => true,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    window: {
      GZCalculator,
      location: { search: '', href: 'http://localhost/' },
      getSelection: () => ({ removeAllRanges() {}, addRange() {} }),
    },
    flatpickr: (sel, opts) => ({
      destroy() {},
      setDate(d) {
        const id = sel.replace(/^#/, '');
        getEl(id).value = d;
        if (opts && typeof opts.onChange === 'function') opts.onChange();
      },
      calendarContainer: { style: {} },
    }),
    setTimeout: () => {},
    document: {
      getElementById: getEl,
      querySelectorAll: (sel) => {
        if (sel === '.cert-block') return [{ id: 'cert-1' }];
        return [];
      },
      querySelector: (sel) => {
        const m = sel.match(/input\[name=(\w+)\]:checked/);
        return m ? { value: radioValues[m[1]] } : null;
      },
      createElement: () => makeEl('dyn'),
      addEventListener: () => {},
    },
  };

  vm.createContext(ctx);
  vm.runInContext(inlineCode, ctx);
  vm.runInContext('const _origRender = renderResults; renderResults = function(rows) { globalThis.__lastRows = rows; return _origRender.apply(this, arguments); };', ctx);

  // Initialize GZ calculator and apply 2020-01-29 preset -> cert-1 -> pension at 58% + 56.94
  getEl('gzCoeffPos').value = '3.36';
  getEl('gzCoeffRank').value = '0.76';
  getEl('gzVyslugaYears').value = '21';
  getEl('gzVyslugaPct').value = '45';
  getEl('certPercent-1').value = '58';
  getEl('fixedExtra').value = '56.94';
  getEl('meritCustom').value = '0';

  ctx.initGzCalculator(null);
  ctx.applyGzPreset('2020-01-29');
  ctx.applyGzToCert(1);

  assert.equal(getEl('certDate-1').value, '2020-01-29');
  assert.equal(getEl('certSalary-1').value, '23211.10');

  ctx.calculate();
  assert.equal(ctx.__lastRows[0].total, 13519.38);
});
