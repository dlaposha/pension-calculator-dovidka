(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GZCalculator = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
  const roundTo10 = (n) => Math.round((n + Number.EPSILON) / 10) * 10;

  // Прожитковий мінімум для працездатних осіб станом на 1 січня відповідного року
  const ABLE_LIVING_WAGES = {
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

  const FIXED_2018_PM = 1762.00;

  // Шкала надбавки за вислугу років (пп. 1 п. 5 Постанови КМУ від 30.08.2017 № 704)
  const VYSLUGA_SCALE = [
    { minYears: 25, pct: 50.0, label: '25 років і більше (50%)' },
    { minYears: 20, pct: 45.0, label: 'від 20 до 25 років (45%)' },
    { minYears: 15, pct: 40.0, label: 'від 15 до 20 років (40%)' },
    { minYears: 10, pct: 35.0, label: 'від 10 до 15 років (35%)' },
    { minYears: 5, pct: 30.0, label: 'від 5 до 10 років (30%)' },
    { minYears: 1, pct: 25.0, label: 'від 1 до 5 років (25%)' },
    { minYears: 0, pct: 0.0, label: 'до 1 року (0%)' },
  ];

  // Довідник середніх відсотків Мін'юсту (УВП та СІЗО, «Головний інженер»)
  const MINJUST_CHIEF_ENGINEER_PRESETS = [
    { date: '2019-03-05', displayDate: '05.03.2019', opsPct: 23.2, premiaPct: 39.0 },
    { date: '2020-01-29', displayDate: '29.01.2020', opsPct: 36.1, premiaPct: 86.7 },
    { date: '2021-01-01', displayDate: '01.01.2021', opsPct: 30.1, premiaPct: 4.1 },
    { date: '2022-01-01', displayDate: '01.01.2022', opsPct: 50.9, premiaPct: 31.0 },
    { date: '2023-01-01', displayDate: '01.01.2023', opsPct: 50.0, premiaPct: 94.0 },
    { date: '2024-01-01', displayDate: '01.01.2024', opsPct: 50.0, premiaPct: 121.4 },
    { date: '2025-01-01', displayDate: '01.01.2025', opsPct: 45.5, premiaPct: 352.4 },
    { date: '2025-06-18', displayDate: '18.06.2025', opsPct: 50.0, premiaPct: 352.4 },
    { date: '2026-01-01', displayDate: '01.01.2026', opsPct: 50.0, premiaPct: 131.0 },
  ];

  function extractYear(dateOrYear) {
    if (typeof dateOrYear === 'number' && Number.isFinite(dateOrYear)) {
      return Math.trunc(dateOrYear);
    }
    if (dateOrYear instanceof Date && !Number.isNaN(dateOrYear.getTime())) {
      return dateOrYear.getFullYear();
    }
    if (typeof dateOrYear === 'string' && dateOrYear.trim()) {
      const isoMatch = dateOrYear.trim().match(/^(\d{4})/);
      if (isoMatch) return parseInt(isoMatch[1], 10);
      const uaMatch = dateOrYear.trim().match(/(\d{4})$/);
      if (uaMatch) return parseInt(uaMatch[1], 10);
    }
    return 2026;
  }

  function getAbleLivingWage(dateOrYear, mode = 'actual') {
    if (mode === 'fixed2018') return FIXED_2018_PM;
    const year = extractYear(dateOrYear);
    if (Object.prototype.hasOwnProperty.call(ABLE_LIVING_WAGES, year)) {
      return ABLE_LIVING_WAGES[year];
    }
    if (year < 2018) return ABLE_LIVING_WAGES[2018];
    return ABLE_LIVING_WAGES[2026];
  }

  function getVyslugaPct(years) {
    const numYears = Number(years);
    if (!Number.isFinite(numYears) || numYears < 1) return 0.0;
    for (const tier of VYSLUGA_SCALE) {
      if (numYears >= tier.minYears) return tier.pct;
    }
    return 0.0;
  }

  function getPresetByDate(dateStr) {
    return MINJUST_CHIEF_ENGINEER_PRESETS.find((p) => p.date === dateStr) || null;
  }

  function calculateGZ(params = {}) {
    const pmMode = params.pmMode === 'fixed2018' ? 'fixed2018' : 'actual';
    const hasCustomPm = params.pm !== undefined && params.pm !== null && params.pm !== '' && Number.isFinite(Number(params.pm)) && Number(params.pm) > 0;
    const pm = hasCustomPm
      ? round2(Number(params.pm))
      : getAbleLivingWage(params.date || params.year || 2026, pmMode);

    const coeffPos = Number.isFinite(Number(params.coeffPos)) ? Number(params.coeffPos) : 3.36;
    const coeffRank = Number.isFinite(Number(params.coeffRank)) ? Number(params.coeffRank) : 0.76;

    const vyslugaType = params.vyslugaType === 'calendar' ? 'calendar' : 'preferential';
    const vyslugaYears = params.vyslugaYears !== undefined && params.vyslugaYears !== '' && Number.isFinite(Number(params.vyslugaYears))
      ? Number(params.vyslugaYears)
      : (vyslugaType === 'calendar' ? 13 : 21);

    const hasCustomVyslugaPct = params.vyslugaPct !== undefined && params.vyslugaPct !== null && params.vyslugaPct !== '' && Number.isFinite(Number(params.vyslugaPct));
    const vyslugaPct = hasCustomVyslugaPct
      ? round2(Number(params.vyslugaPct))
      : getVyslugaPct(vyslugaYears);

    const opsPct = Number.isFinite(Number(params.opsPct)) ? round2(Number(params.opsPct)) : 0;
    const limitOps50 = params.limitOps50 !== false;
    const premiaPct = Number.isFinite(Number(params.premiaPct)) ? round2(Number(params.premiaPct)) : 0;

    const po = roundTo10(pm * coeffPos);
    const oz = roundTo10(pm * coeffRank);
    const vyslugaAmount = round2((po + oz) * (vyslugaPct / 100));

    const opsCapped = Boolean(limitOps50 && opsPct > 50);
    const effectiveOpsPct = opsCapped ? 50.0 : opsPct;
    const opsCapNote = opsCapped
      ? `Обмежено до 50,0% (замість ${opsPct.toFixed(1)}%) — наказ Мін'юсту № 925/5, лист від 05.06.2026 № 83264`
      : '';

    const opsAmount = round2((po + oz + vyslugaAmount) * (effectiveOpsPct / 100));
    const premiaAmount = round2(po * (premiaPct / 100));
    const totalGZ = round2(po + oz + vyslugaAmount + opsAmount + premiaAmount);

    return {
      pm,
      pmMode,
      coeffPos,
      coeffRank,
      po,
      oz,
      vyslugaType,
      vyslugaYears,
      vyslugaPct,
      vyslugaAmount,
      opsPct,
      effectiveOpsPct,
      opsCapped,
      opsCapNote,
      opsAmount,
      premiaPct,
      premiaAmount,
      totalGZ,
    };
  }

  return {
    round2,
    roundTo10,
    ABLE_LIVING_WAGES,
    FIXED_2018_PM,
    VYSLUGA_SCALE,
    MINJUST_CHIEF_ENGINEER_PRESETS,
    extractYear,
    getAbleLivingWage,
    getVyslugaPct,
    getPresetByDate,
    calculateGZ,
  };
});
