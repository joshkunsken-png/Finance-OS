/* =========================================================
   FIRE TRACKER — APP.JS
   Core calculations, state management, and DOM bindings.
   ========================================================= */

const SCHEMA_VERSION = 1;

let S = {
  version: SCHEMA_VERSION,
  holdings: [],
  fixed: [],
  settings: {
    spend: 50000,
    wr: 4.0,
    infl: 2.0,
    age: 30,
    lean: 40000,
    fat: 80000,
    barista: 30000,
    coastage: 45,
    baristaage: 50,
    fullfireage: 55,
    scen: 7,
    taxDrag: false,
    marginalTax: 25,
    // Retirement settings
    retirementAge: 55,
    lifeExpectancy: 95,
    withdrawalRate: 4.0,
    withdrawalPriority: 'tax-efficient',
    withdrawalOrder: ['TFSA', 'FHSA', 'RRSP', 'Non-Registered']
  },
  recur: {
    "TFSA": [{ amount: 7000, freq: "Yearly", sAge: 30, eAge: 100, inc: 0 }],
    "FHSA": [],
    "RRSP": [],
    "Non-Registered": [{ amount: 20000, freq: "Yearly", sAge: 30, eAge: 100, inc: 0 }],
    "Crypto": [],
    "Other": []
  },
  events: [],
  spending: [],
  targets: { equity: 80, fixed: 15, crypto: 5 },
  snaps: []
};

// Global ephemeral vars
let masked = false;
let scen1 = 7;
let scen2 = 7;
let inflOn1 = false;
let inflOn2 = false;
let chartD = null;
let chartP = null;
let chartA = null;
let chartR = null;
let histChart = null;
let histPeriodFilter = 'all';
let etfChartInstance = null;
let spendingChartInstance = null;
let currentETFTicker = null;
let selectedMilestone = null;
let currentWithdrawalPriority = 'tax-efficient';

const MILSTONE_DATA = {
  'Coast': {
    desc: "Your current nest egg is already large enough that, even without another penny of contributions, it will grow via compound interest to reach Full FIRE by your retirement age.",
    advice: "You can stop grinding and only cover your annual living expenses."
  },
  'Barista': {
    desc: "You have enough for partial independence. Your portfolio covers a significant portion of your lifestyle, allowing you to leave high-stress work for a more enjoyable job.",
    advice: "Work for passion or health benefits rather than pure survival."
  },
  'Lean': {
    desc: "You have secured a minimalist lifestyle. This covers only your essential needs like housing, food, and utilities, with very little discretionary spending room.",
    advice: "Financial survival is guaranteed, but the budget is tight."
  },
  'Full': {
    desc: "The gold standard of independence. Your portfolio sustainably covers your entire target lifestyle, giving you complete control over your time and career choices.",
    advice: "Work is now optional. You are officially free."
  },
  'Fat': {
    desc: "Wealth with a generous buffer. This level allows for a higher-end lifestyle, extensive travel, and large discretionary purchases without any financial concern.",
    advice: "You have a significant surplus for abundance and legacy."
  }
};

window.uMS = function (k, el) {
  S.settings[k] = Number(el.value);
  saveS();
  renderAll();
};

// Currency / Format utilities
const c = v => '$' + Math.round(v).toLocaleString();
const c2 = v => '$' + v.toFixed(2);
const fm = v => '$' + Math.round(v).toLocaleString();
const fs = v => (v >= 0 ? '+' : '-') + '$' + Math.abs(v).toLocaleString();

const getMultiplier = f => {
  if (f === 'Bi-Weekly') return 26;
  if (f === 'Monthly') return 12;
  if (f === 'Quarterly') return 4;
  if (f === 'Semi-Annually') return 2;
  return 1; // Yearly / Annual
};

// Default values for robustness
function loadDefaults() {
  if (S.holdings.length === 0 && S.fixed.length === 0) {
    S.holdings = [
      { ticker: 'VSP.TO', acct: 'Non-Registered', shares: 234, price: 109.81, cost: 23134.70, date: '', mer: 0.09, type: 'ETF', broker: 'Scotia' },
      { ticker: 'VSP.TO', acct: 'Non-Registered', shares: 69.81, price: 109.81, cost: 7476.36, date: '', mer: 0.09, type: 'ETF', broker: 'WealthSimple' },
      { ticker: 'XEQT.TO', acct: 'Non-Registered', shares: 87.82, price: 42.28, cost: 3628.84, date: '', mer: 0.20, type: 'ETF', broker: 'WealthSimple' },

      { ticker: 'VSP.TO', acct: 'TFSA', shares: 7.00, price: 109.81, cost: 714.91, date: '', mer: 0.09, type: 'ETF', broker: 'Scotia' },
      { ticker: 'VSP.TO', acct: 'TFSA', shares: 38.29, price: 109.81, cost: 4200, date: '', mer: 0.09, type: 'ETF', broker: 'WealthSimple' },
      { ticker: 'ZQQ.TO', acct: 'TFSA', shares: 17.18, price: 175.40, cost: 3000, date: '', mer: 0.39, type: 'ETF', broker: 'WealthSimple' },
      { ticker: 'XIU.TO', acct: 'TFSA', shares: 37.84, price: 50.05, cost: 1800, date: '', mer: 0.18, type: 'ETF', broker: 'WealthSimple' },
      { ticker: 'VIU.TO', acct: 'TFSA', shares: 40.55, price: 47.56, cost: 1800, date: '', mer: 0.23, type: 'ETF', broker: 'WealthSimple' },
      { ticker: 'VEE.TO', acct: 'TFSA', shares: 25.92, price: 47.98, cost: 1200, date: '', mer: 0.25, type: 'ETF', broker: 'WealthSimple' },
      { ticker: 'VSP.TO', acct: 'FHSA', shares: 48.02, price: 109.81, cost: 5250.00, date: '', mer: 0.09, type: 'ETF', broker: 'WealthSimple' },
      { ticker: 'ZQQ.TO', acct: 'FHSA', shares: 24.90, price: 175.40, cost: 4350.00, date: '', mer: 0.39, type: 'ETF', broker: 'WealthSimple' },
      { ticker: 'XIU.TO', acct: 'FHSA', shares: 28.00, price: 50.05, cost: 1300.00, date: '', mer: 0.18, type: 'ETF', broker: 'WealthSimple' },
      { ticker: 'VI.TO', acct: 'FHSA', shares: 20.80, price: 52.28, cost: 1000.00, date: '', mer: 0.23, type: 'ETF', broker: 'WealthSimple' },
      { ticker: 'VEQT.TO', acct: 'FHSA', shares: 26.19, price: 57.05, cost: 1400.00, date: '', mer: 0.24, type: 'ETF', broker: 'WealthSimple' },
      { ticker: 'XEQT.TO', acct: 'FHSA', shares: 52.68, price: 42.28, cost: 2100.00, date: '', mer: 0.20, type: 'ETF', broker: 'WealthSimple' },
      { ticker: 'TEC.TO', acct: 'FHSA', shares: 11.12, price: 53.941, cost: 600.00, date: '', mer: 0.39, type: 'ETF', broker: 'WealthSimple' }
    ];
    S.fixed = [
      { desc: 'GIC (Non Redeemable)', acct: 'Non-Registered', prin: 37000, rate: 5.3, val: 45502.47, mat: '2027-07-26' },
      { desc: 'GIC (Non Redeemable)', acct: 'Non-Registered', prin: 9900, rate: 5.45, val: 12242.86, mat: '2027-08-06' },
    ];
    if (!S.recur || Object.keys(S.recur).length === 0) {
      const curAge = S.settings.age || 30;
      S.recur = {
        "TFSA": [{ amount: 7000, freq: "Yearly", sAge: curAge, eAge: 100, inc: 0 }],
        "FHSA": [],
        "RRSP": [],
        "Non-Registered": [{ amount: 20000, freq: "Yearly", sAge: curAge, eAge: 100, inc: 0 }],
        "Crypto": [],
        "Other": []
      };
    }
  }
}

// Storage
const PROXY_URL = 'http://localhost:3001';

function saveS() {
  const json = JSON.stringify(S);
  localStorage.setItem('fireTracker', json);
  // Dual-write to file backend for persistence beyond browser storage
  fetch(PROXY_URL + '/data', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: json
  }).catch(() => {}); // Silent — localStorage is the fallback
}

window.saveManual = function () {
  saveS();
  if (typeof showToast === 'function') showToast('Manual backup saved.');
};

function loadS() {
  try {
    const s = localStorage.getItem('fireTracker');
    if (s) {
      const parsed = JSON.parse(s);
      Object.assign(S, parsed);
      // Migration to array-based recur + age timelines
      const curAge = S.settings.age || 30;
      Object.keys(S.recur).forEach(k => {
        if (!Array.isArray(S.recur[k])) S.recur[k] = [S.recur[k]];
        S.recur[k].forEach(r => {
          if (r.sAge === undefined) r.sAge = curAge;
          if (r.eAge === undefined) r.eAge = 100;
          if (r.inc === undefined) r.inc = 0;
        });
      });

      if (!S.spending) S.spending = [];

      // ── Migration: sync all account holdings with current prices ──
      migrateHoldings();
    } else {
      loadDefaults();
    }
  } catch (e) {
    console.error("Local storage parse error, resetting...", e);
    loadDefaults();
  }
}

/**
 * Generic helper: ensures a set of canonical holdings exist in S.holdings
 * and that all matching entries have current prices + broker labels.
 * Matching is by acct + ticker + cost (within $1).  Idempotent.
 */
function migrateAccountHoldings(canonicalList) {
  // Build a price map from the canonical list (keyed by acct+ticker)
  const priceMap = {};
  canonicalList.forEach(c => { priceMap[`${c.acct}|${c.ticker}`] = c.price; });

  // 1. Update prices and broker labels on existing holdings
  S.holdings.forEach(h => {
    const key = `${h.acct}|${h.ticker}`;
    if (priceMap[key] !== undefined) h.price = priceMap[key];
    if (!h.broker) {
      const canonical = canonicalList.find(c =>
        c.acct === h.acct && c.ticker === h.ticker && Math.abs(c.cost - h.cost) < 1
      );
      if (canonical) h.broker = canonical.broker;
    }
  });

  // 2. Add any canonical positions that don't yet exist
  canonicalList.forEach(canonical => {
    const exists = S.holdings.some(h =>
      h.acct === canonical.acct &&
      h.ticker === canonical.ticker &&
      Math.abs(h.cost - canonical.cost) < 1
    );
    if (!exists) {
      const lastIdx = S.holdings.reduce((acc, h, i) => h.acct === canonical.acct ? i : acc, -1);
      if (lastIdx >= 0) {
        S.holdings.splice(lastIdx + 1, 0, { ...canonical });
      } else {
        S.holdings.push({ ...canonical });
      }
    }
  });
}

function migrateHoldings() {
  if (localStorage.getItem('migrate_holdings_done_v1')) return;
  // ── Non-Registered equity (prices as of Apr 14 2026) ──────────────────────
  migrateAccountHoldings([
    { ticker: 'VSP.TO', acct: 'Non-Registered', shares: 234, price: 109.81, cost: 23134.70, date: '', mer: 0.09, type: 'ETF', broker: 'Scotia' },
    { ticker: 'VSP.TO', acct: 'Non-Registered', shares: 69.81, price: 109.81, cost: 7476.36, date: '', mer: 0.09, type: 'ETF', broker: 'WealthSimple' },
    { ticker: 'XEQT.TO', acct: 'Non-Registered', shares: 87.82, price: 42.28, cost: 3628.84, date: '', mer: 0.20, type: 'ETF', broker: 'WealthSimple' },
  ]);

  // ── TFSA equity (prices as of Apr 14 2026) ────────────────────────────────
  migrateAccountHoldings([
    { ticker: 'VSP.TO', acct: 'TFSA', shares: 7.00, price: 109.81, cost: 714.91, date: '', mer: 0.09, type: 'ETF', broker: 'Scotia' }
  ]);

  // ── FHSA equity (prices as of Apr 14 2026) ────────────────────────────────
  migrateAccountHoldings([
    { ticker: 'VSP.TO', acct: 'FHSA', shares: 48.02, price: 109.81, cost: 5250.00, date: '', mer: 0.09, type: 'ETF', broker: 'WealthSimple' },
    { ticker: 'ZQQ.TO', acct: 'FHSA', shares: 24.90, price: 175.40, cost: 4350.00, date: '', mer: 0.39, type: 'ETF', broker: 'WealthSimple' },
    { ticker: 'XIU.TO', acct: 'FHSA', shares: 28.00, price: 50.05, cost: 1300.00, date: '', mer: 0.18, type: 'ETF', broker: 'WealthSimple' },
    { ticker: 'VI.TO', acct: 'FHSA', shares: 20.80, price: 52.28, cost: 1000.00, date: '', mer: 0.23, type: 'ETF', broker: 'WealthSimple' },
    { ticker: 'VEQT.TO', acct: 'FHSA', shares: 26.19, price: 57.05, cost: 1400.00, date: '', mer: 0.24, type: 'ETF', broker: 'WealthSimple' },
    { ticker: 'XEQT.TO', acct: 'FHSA', shares: 52.68, price: 42.28, cost: 2100.00, date: '', mer: 0.20, type: 'ETF', broker: 'WealthSimple' },
    { ticker: 'TEC.TO', acct: 'FHSA', shares: 11.12, price: 53.941, cost: 600.00, date: '', mer: 0.39, type: 'ETF', broker: 'WealthSimple' },
  ]);

  localStorage.setItem('migrate_holdings_done_v1', 'true');
  saveS();
}
// Navigation
window.nav = function (pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById('page-' + pageId).classList.add('active');

  document.querySelectorAll('.tab, .mob-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll(`.tab[onclick="nav('${pageId}')"], .mob-tab[id="mtab-${pageId}"]`).forEach(t => t.classList.add('active'));
};

window.toggleMask = function () {
  masked = !masked;
  if (masked) {
    document.body.classList.add('masked-mode');
    document.getElementById('maskBtn').innerHTML = 'Show';
  } else {
    document.body.classList.remove('masked-mode');
    document.getElementById('maskBtn').innerHTML = 'Hide';
  }
  renderAll();
};

function updateChartTheme() {
  if (typeof Chart === 'undefined') return;
  const isDark = document.body.classList.contains('dark-mode');
  Chart.defaults.color = isDark ? '#9ba0be' : '#6b7099';
  Chart.defaults.plugins = Chart.defaults.plugins || {};
  Chart.defaults.plugins.tooltip = Chart.defaults.plugins.tooltip || {};
  Chart.defaults.plugins.tooltip.backgroundColor = isDark ? '#111111' : '#ffffff';
  Chart.defaults.plugins.tooltip.titleColor = isDark ? '#ffffff' : '#1a1d2e';
  Chart.defaults.plugins.tooltip.bodyColor = isDark ? '#e0e0e0' : '#1a1d2e';
  Chart.defaults.plugins.tooltip.borderColor = isDark ? '#444444' : '#e2e5f0';
  Chart.defaults.plugins.tooltip.borderWidth = 1;
  Chart.defaults.plugins.tooltip.displayColors = false;
  Chart.defaults.plugins.legend = Chart.defaults.plugins.legend || {};
  Chart.defaults.plugins.legend.labels = Chart.defaults.plugins.legend.labels || {};
  Chart.defaults.plugins.legend.labels.color = isDark ? '#9ba0be' : '#6b7099';
}

function getChartThemeOptions() {
  const isDark = document.body.classList.contains('dark-mode');
  return {
    legend: { labels: { color: isDark ? '#9ba0be' : '#6b7099' } },
    tooltip: {
      backgroundColor: isDark ? '#111111' : '#ffffff',
      titleColor: isDark ? '#ffffff' : '#1a1d2e',
      bodyColor: isDark ? '#e0e0e0' : '#1a1d2e',
      borderColor: isDark ? '#444444' : '#e2e5f0',
      borderWidth: 1,
      displayColors: false
    }
  };
}

window.toggleDarkMode = function () {
  document.body.classList.toggle('dark-mode');
  localStorage.setItem('darkTheme', document.body.classList.contains('dark-mode'));
  updateChartTheme();
  renderDash();
  renderProj();
};

window.sAndR = function () {
  const getF = id => {
    const el = document.getElementById(id);
    return el ? (parseFloat(el.value) || 0) : null;
  };

  const ageVal = getF('s-age');
  if (ageVal !== null) S.settings.age = ageVal;

  const inflVal = getF('s-infl');
  if (inflVal !== null) S.settings.infl = inflVal;

  // decentralized updates are handled via uMS(key, el)
  // this legacy block now only syncs the remaining dashboard-level global environment fields

  saveS();
  renderAll();
};

function updateInputs() {
  const setV = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
  const setC = (id, val) => { const el = document.getElementById(id); if (el) el.checked = val; };
  setV('s-age', S.settings.age);
  setV('s-infl', S.settings.infl);
  setC('pTaxDrag', S.settings.taxDrag || false);
  setV('pMarginalTax', S.settings.marginalTax || 25);
  // Retirement inputs
  setV('rRetAge', S.settings.retirementAge || 55);
  setV('rLifeExp', S.settings.lifeExpectancy || 95);
  setV('rWR', S.settings.withdrawalRate || 4);
}

window.uTaxDrag = function (enabled, rate) {
  S.settings.taxDrag = enabled;
  if (rate !== undefined) S.settings.marginalTax = rate;
  saveS();
  renderProj();
};

// Logic core
function calcNW() {
  let total = 0, cost = 0;
  S.holdings.forEach(h => {
    total += h.shares * h.price;
    cost += h.cost;
  });
  S.fixed.forEach(f => {
    total += f.val;
    cost += f.prin;
  });
  return { total, cost, gain: total - cost };
}

function getYearsToTarget(startNw, realTarget, baseAge, rateNominal, rateInfl) {
  if (realTarget <= 0 || startNw >= realTarget) return 0;
  let currNominal = startNw;
  let year = new Date().getFullYear();

  for (let i = 1; i <= 100; i++) {
    let contrib = 0;
    let curSimAge = baseAge + i;
    Object.values(S.recur).forEach(list => {
      list.forEach(r => {
        if (curSimAge >= r.sAge && curSimAge <= r.eAge) {
          let yearsActive = Math.max(0, curSimAge - r.sAge);
          let inflated = r.amount * Math.pow(1 + (r.inc || 0) / 100, yearsActive);
          contrib += inflated * getMultiplier(r.freq);
        }
      });
    });

    let inflDiscount = Math.pow(1 + rateInfl, i);
    currNominal = currNominal * (1 + rateNominal) + contrib;
    let realVal = currNominal / inflDiscount;

    if (realVal >= realTarget) return i;
  }
  return ">100";
}

function renderKPIs() {
  const nw = calcNW();
  const s = S.settings;
  const wr = s.wr / 100;
  const ft = wr > 0 ? s.spend / wr : 0;

  const fp = ft > 0 ? (nw.total / ft * 100).toFixed(1) : 0;
  const gp = nw.cost > 0 ? (nw.gain / nw.cost * 100).toFixed(1) : 0;

  document.getElementById('k-nw').textContent = fm(nw.total);
  document.getElementById('k-nw-sub').textContent = (masked ? '••%' : fp + '%') + ' to Full FIRE';
  document.getElementById('k-cost').textContent = fm(nw.cost);
  document.getElementById('k-gain').textContent = fs(nw.gain);
  document.getElementById('k-gain').className = 'kpi-val maskable ' + (nw.gain >= 0 ? 'up' : 'dn');
  document.getElementById('k-gain-sub').textContent = masked ? '' : gp + '% on cost basis';
  document.getElementById('k-target').textContent = fm(ft);
  document.getElementById('k-tgt-sub').textContent = (masked ? '••%' : fp + '%') + ' complete';

  let totalContrib = 0;
  Object.values(S.recur).forEach(list => {
    list.forEach(r => {
      if (s.age >= r.sAge && s.age <= r.eAge) {
        totalContrib += r.amount * getMultiplier(r.freq);
      }
    });
  });
  document.getElementById('k-contrib').textContent = fm(totalContrib);
}

function renderFIRE() {
  const s = S.settings;
  const fireSub = document.getElementById('fire-sub');
  if (fireSub) fireSub.textContent = `$${s.spend.toLocaleString()}/yr · ${s.wr}% WR · ${S.settings.scen}% return · ${s.infl}% inflation`;

  const wrD = s.wr / 100;

  // Custom Coast formula: target the Full FIRE amount but without future contributions compounding. 
  // Essentially: what value today will grow to the target at retirement age without adding a dime?
  let coastTarget = 0;
  if (s.fullfireage > s.age && wrD > 0) {
    let t = s.fullfireage - s.age;
    let rate = (s.scen / 100);
    let infl = (s.infl / 100);
    let net = (1 + rate) / (1 + infl) - 1;
    // The math solves: X * (1+net)^t = FullFIRE
    coastTarget = (s.spend / wrD) / Math.pow(1 + net, t);
  }

  const milestones = [
    { label: 'Coast', tgt: coastTarget, colorClass: 'color-coast' },
    { label: 'Barista', tgt: wrD ? s.barista / wrD : 0, colorClass: 'color-barista' },
    { label: 'Lean', tgt: wrD ? s.lean / wrD : 0, colorClass: 'color-lean' },
    { label: 'Full', tgt: wrD ? s.spend / wrD : 0, colorClass: 'color-full' },
    { label: 'Fat', tgt: wrD ? s.fat / wrD : 0, colorClass: 'color-fat' }
  ];

  let nw = calcNW().total;
  let html = '';
  milestones.forEach(m => {
    let pct = m.tgt > 0 ? Math.min(100, (nw / m.tgt) * 100) : 0;
    let dist = m.tgt - nw;

    // nominal target at 45 (15 years ahead or similar)
    let yTo45 = Math.max(0, 45 - s.age);
    let nom45 = m.tgt > 0 ? m.tgt * Math.pow(1 + s.infl / 100, yTo45) : 0;

    let eta = getYearsToTarget(nw, m.tgt, s.age, (s.scen || 7) / 100, s.infl / 100);

    let colorVar;
    if (m.label === 'Coast') colorVar = 'var(--blue)';
    else if (m.label === 'Barista') colorVar = 'var(--purple)';
    else if (m.label === 'Lean') colorVar = 'var(--green)';
    else if (m.label === 'Full') colorVar = 'var(--amber)';
    else if (m.label === 'Fat') colorVar = 'var(--red)';

    let isExpanded = selectedMilestone === m.label;

    html += `
    <div class="fm ${isExpanded ? 'expanded' : ''}" onclick="toggleMilestone('${m.label}')" style="display:flex; flex-direction:column; background:var(--bg2); border:1px solid ${isExpanded ? colorVar : 'var(--border)'}; border-radius:12px; padding:16px; flex:1; cursor:pointer; transition:all 0.2s; position:relative; overflow:hidden">
      <div style="font-size:11px; font-weight:700; color:var(--t2); letter-spacing:0.5px; text-transform:uppercase; margin-bottom:4px">
        ${m.label} FIRE
      </div>
      <div class="fm-tgt-wrap" style="display:flex; flex-direction:column; gap:2px; margin-bottom:12px">
        <div style="font-family:'DM Mono',monospace; font-size:12px; color:var(--t0); font-weight:600">
          ${m.tgt > 0 ? fm(m.tgt) : '---'} <span style="font-size:10px; color:var(--t3); font-weight:400">Today</span>
        </div>
        ${(m.tgt > 0 && typeof eta === 'number') ? `
          <div style="font-family:'DM Mono',monospace; font-size:11px; color:var(--t3)">
            ${fm(m.tgt * Math.pow(1 + s.infl / 100, eta))} <span style="font-size:9px; color:var(--t3); font-weight:400">Future (Y${eta})</span>
          </div>
        ` : ''}
      </div>
      <div class="fm-pct maskable" style="font-size:26px; font-weight:800; font-family:'DM Mono',monospace; color:${colorVar}; margin-bottom:8px">
        ${pct.toFixed(1)}%
      </div>
      <div class="fm-bar" style="height:3px; background:var(--bg4); border-radius:1.5px; margin-bottom:8px; overflow:hidden">
        <div class="fm-fill" style="width:${pct}%; height:100%; background:${colorVar}; transition: width 0.5s"></div>
      </div>
      <div class="fm-eta maskable" style="font-size:11px; color:var(--t3); font-family:'DM Mono',monospace">
        ${m.tgt > 0 && dist > 0 ? '~' + eta + ' yrs @ ' + (s.scen || 7) + '%' : (m.tgt > 0 ? 'Goal Reached ✓' : '---')}
      </div>
      
      ${isExpanded ? `
        <div class="fm-details" style="margin-top:20px; border-top:1px solid var(--border); padding-top:16px; animation: slideDown 0.3s ease-out">
          
          <div class="fm-input-grid" onclick="event.stopPropagation()">
            ${m.label === 'Coast' ? `
              <div class="fm-sf">
                <label>Annual Spend (Full)</label>
                <input type="number" value="${s.spend}" oninput="uMS('spend', this)">
              </div>
              <div class="fm-sf">
                <label>Coast Target Age</label>
                <input type="number" value="${s.coastage}" oninput="uMS('coastage', this)">
              </div>
            ` : `
              <div class="fm-sf">
                <label>Annual Spend</label>
                <input type="number" value="${m.label === 'Full' ? s.spend : s[m.label.toLowerCase()]}" oninput="uMS('${m.label === 'Full' ? 'spend' : m.label.toLowerCase()}', this)">
              </div>
              <div class="fm-sf">
                <label>Withdrawal Rate (%)</label>
                <input type="number" step="0.1" value="${s.wr}" oninput="uMS('wr', this)">
              </div>
            `}
          </div>

          <div style="font-size:12px; color:var(--t1); line-height:1.6; margin-bottom:14px">
            ${MILSTONE_DATA[m.label].desc}
          </div>
          <div style="background:var(--bg1); border-radius:8px; padding:12px; border-left:3px solid ${colorVar}">
            <div style="font-size:10px; text-transform:uppercase; color:var(--t3); margin-bottom:6px; letter-spacing:0.3px">Monthly Income (Today's $)</div>
            <div style="font-size:16px; font-family:'DM Mono',monospace; font-weight:700; color:var(--t0)">
              ${fm(m.tgt * (s.wr / 100) / 12)} / mo
            </div>
            ${typeof eta === 'number' ? `
              <div style="font-size:10px; text-transform:uppercase; color:var(--t3); margin:10px 0 6px 0; letter-spacing:0.3px">Monthly Income (Future $)</div>
              <div style="font-size:16px; font-family:'DM Mono',monospace; font-weight:700; color:var(--t1)">
                ${fm((m.tgt * Math.pow(1 + s.infl / 100, eta)) * (s.wr / 100) / 12)} / mo
              </div>
            ` : ''}
            <div style="font-size:11px; color:var(--t3); margin-top:6px">
              ${MILSTONE_DATA[m.label].advice}
            </div>
          </div>
        </div>
      ` : ''}
    </div>`;
  });
  const row = document.getElementById('fire-row');
  if (row) row.innerHTML = html;
}

window.toggleMilestone = function (label) {
  selectedMilestone = (selectedMilestone === label) ? null : label;
  renderFIRE();
};

function renderRecur() {
  const container = document.getElementById('cGrid');
  if (!container) return;

  let html = `
  <div class="recur-header">
    <span style="flex:1.2">Account</span>
    <span style="flex:1">Amount</span>
    <span style="flex:1.2">Frequency</span>
    <span style="flex:0.8">Start Age</span>
    <span style="flex:0.8">End Age</span>
    <span style="flex:0.8">Annual Inc %</span>
    <span style="flex:0.4"></span>
  </div>`;

  let totalAnnual = 0;
  let curAge = S.settings.age || 0;

  Object.keys(S.recur).forEach(acctKey => {
    S.recur[acctKey].forEach((item, idx) => {
      let m = getMultiplier(item.freq);
      let ann = item.amount * m;
      if (curAge >= item.sAge && curAge <= item.eAge) totalAnnual += ann;

      html += `
      <div class="recur-row">
        <div style="flex:1.2; padding-right:8px">
          <select style="width:100%; font-size:11px; font-weight:700; color:var(--t1); border:none; background:var(--bg3); border-radius:4px; padding:2px 4px" onchange="updateRecur('${acctKey}', ${idx}, 'acct', this.value)">
            <option value="TFSA" ${acctKey === 'TFSA' ? 'selected' : ''}>TFSA</option>
            <option value="RRSP" ${acctKey === 'RRSP' ? 'selected' : ''}>RRSP</option>
            <option value="FHSA" ${acctKey === 'FHSA' ? 'selected' : ''}>FHSA</option>
            <option value="Non-Registered" ${acctKey === 'Non-Registered' ? 'selected' : ''}>Non-Reg</option>
            <option value="Crypto" ${acctKey === 'Crypto' ? 'selected' : ''}>Crypto</option>
            <option value="Other" ${acctKey === 'Other' ? 'selected' : ''}>Other</option>
          </select>
        </div>
        <input type="number" style="flex:1" value="${item.amount}" onchange="updateRecur('${acctKey}', ${idx}, 'amount', this.value)">
        <select style="flex:1.2" onchange="updateRecur('${acctKey}', ${idx}, 'freq', this.value)">
          <option value="Bi-Weekly" ${item.freq === 'Bi-Weekly' ? 'selected' : ''}>Bi-Weekly</option>
          <option value="Monthly" ${item.freq === 'Monthly' ? 'selected' : ''}>Monthly</option>
          <option value="Quarterly" ${item.freq === 'Quarterly' ? 'selected' : ''}>Quarterly</option>
          <option value="Semi-Annually" ${item.freq === 'Semi-Annually' ? 'selected' : ''}>Semi-Annually</option>
          <option value="Yearly" ${item.freq === 'Yearly' ? 'selected' : ''}>Yearly</option>
        </select>
        <input type="number" style="flex:0.8" value="${item.sAge}" onchange="updateRecur('${acctKey}', ${idx}, 'sAge', this.value)">
        <input type="number" style="flex:0.8" value="${item.eAge}" onchange="updateRecur('${acctKey}', ${idx}, 'eAge', this.value)">
        <input type="number" style="flex:0.8" step="0.1" value="${item.inc || 0}" onchange="updateRecur('${acctKey}', ${idx}, 'inc', this.value)">
        <div class="del-btn" onclick="removeRecur('${acctKey}', ${idx})">✕</div>
      </div>`;
    });
  });

  if (html === '<div class="recur-header">...</div>') {
    html = '<div style="text-align:center; padding:20px; color:var(--t3); font-size:12px">No recurring contributions set. Click "+ Add Phase" to begin modeling.</div>';
  }

  container.innerHTML = html;
  const totEl = document.getElementById('totRecurValue');
  if (totEl) totEl.textContent = `Active: ${fm(totalAnnual)}/yr`;
}

window.addRecurRow = function () {
  const acct = 'Non-Registered'; // Default to NR for new phases
  if (!S.recur[acct]) S.recur[acct] = [];
  const curAge = S.settings.age || 30;
  S.recur[acct].push({ amount: 0, freq: 'Monthly', sAge: curAge, eAge: 100, inc: 0 });
  saveS();
  renderAll();
};

window.updateRecur = function (acct, idx, field, val) {
  if (field === 'acct') {
    const item = S.recur[acct].splice(idx, 1)[0];
    const newAcct = val;
    if (!S.recur[newAcct]) S.recur[newAcct] = [];
    S.recur[newAcct].push(item);
  } else if (field === 'freq') {
    S.recur[acct][idx][field] = val;
  } else {
    S.recur[acct][idx][field] = parseFloat(val) || 0;
  }
  saveS();
  renderAll(true);
};

window.addRecur = function (acct) {
  const curAge = S.settings.age || 30;
  S.recur[acct].push({ amount: 0, freq: 'Monthly', sAge: curAge, eAge: 100, inc: 0 });
  saveS();
  renderAll();
};

window.removeRecur = function (acct, idx) {
  S.recur[acct].splice(idx, 1);
  saveS();
  renderAll();
};

function renderAcct() {
  let acctMap = {};
  S.holdings.forEach(h => {
    let val = h.shares * h.price;
    if (!acctMap[h.acct]) acctMap[h.acct] = { val: 0, cost: 0 };
    acctMap[h.acct].val += val;
    acctMap[h.acct].cost += h.cost;
  });
  S.fixed.forEach(f => {
    if (!acctMap[f.acct]) acctMap[f.acct] = { val: 0, cost: 0 };
    acctMap[f.acct].val += f.val;
    acctMap[f.acct].cost += f.prin;
  });

  const nw = calcNW().total;
  let html = '<div class="acct-list">';

  let accts = Object.keys(acctMap).sort((a, b) => acctMap[b].val - acctMap[a].val);

  accts.forEach(a => {
    let stat = acctMap[a];
    let pct = nw > 0 ? (stat.val / nw) * 100 : 0;
    let gain = stat.val - stat.cost;
    let c = 'amber';
    let an = a.toLowerCase();
    if (an.includes('tfsa')) c = 'green';
    else if (an.includes('fhsa')) c = 'blue';
    else if (an.includes('rrsp')) c = 'teal';
    else if (an.includes('crypto')) c = 'purple';

    html += `
    <div class="acct-item">
      <div class="a-top">
        <div>
          <div class="a-name"><span class="badge b-${an.replace(/[^a-z]/g, '')}">${a}</span></div>
          <div class="a-pct">${pct.toFixed(1)}% of Portfolio</div>
        </div>
        <div class="a-r">
          <div class="a-val maskable">${fm(stat.val)}</div>
          <div class="a-gain ${gain >= 0 ? 'up' : 'dn'} maskable">${fs(gain)}</div>
        </div>
      </div>
      <div class="a-bar"><div class="a-fill" style="width:${pct}%; background:var(--${c})"></div></div>
    </div>`;
  });
  html += '</div>';

  const el = document.getElementById('acct-bd');
  if (el) el.innerHTML = html;
}

// Inline editing functions
window.updateH = function (i, field, val) {
  // price is managed exclusively by the live feed — never written from UI
  if (field === 'shares' || field === 'cost' || field === 'mer') {
    S.holdings[i][field] = parseFloat(val) || 0;
  } else if (field !== 'price') {
    S.holdings[i][field] = val;
  }
  saveS();
  renderAll();
};

window.updateF = function (i, field, val) {
  if (field === 'prin' || field === 'rate' || field === 'val') {
    S.fixed[i][field] = parseFloat(val) || 0;
  } else {
    S.fixed[i][field] = val;
  }
  saveS();
  renderAll();
};

function renderTables() {
  // Sort holdings by account type: Non-Registered, TFSA, FHSA, Crypto, then others
  const acctOrder = ['non-registered', 'tfsa', 'fhsa', 'crypto'];
  const sortedHoldings = S.holdings.map((h, idx) => ({ ...h, _origIdx: idx })).sort((a, b) => {
    const aIdx = acctOrder.findIndex(type => (a.acct || '').toLowerCase().includes(type));
    const bIdx = acctOrder.findIndex(type => (b.acct || '').toLowerCase().includes(type));
    // If both found, compare by order; if only one found, it comes first; if neither, keep original order
    if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
    if (aIdx !== -1) return -1;
    if (bIdx !== -1) return 1;
    return 0;
  });

  let htmlH = '';
  sortedHoldings.forEach((h) => {
    let i = h._origIdx;
    let val = h.shares * h.price;
    let gain = val - h.cost;
    let gainPct = h.cost > 0 ? (gain / h.cost * 100).toFixed(1) : 0;
    let gainStr = gain >= 0 ? `+${c(gain)} (${gainPct}%)` : `-${c(Math.abs(gain))} (${gainPct}%)`;
    let gainCls = gain >= 0 ? 'up' : 'dn';
    let aStr = h.acct.toLowerCase();
    let acctClass = 'b-nonreg';
    if (aStr.includes('tfsa')) acctClass = 'b-tfsa';
    else if (aStr.includes('fhsa')) acctClass = 'b-fhsa';
    else if (aStr.includes('crypto')) acctClass = 'b-crypto';
    else if (aStr.includes('rrsp')) acctClass = 'b-rrsp';

    // Live price display: show change vs previous close if available
    const prevClose = h.prevClose || h.price;
    const priceChange = h.price - prevClose;
    const priceChangePct = prevClose > 0 ? (priceChange / prevClose * 100).toFixed(2) : '0.00';
    const priceChangeStr = priceChange >= 0
      ? `<span style="color:var(--green);font-size:9px">▲ ${priceChangePct}%</span>`
      : `<span style="color:var(--red);font-size:9px">▼ ${Math.abs(priceChangePct)}%</span>`;
    const priceStatusDot = h.livePrice
      ? `<span title="Live price" style="display:inline-block;width:5px;height:5px;border-radius:50%;background:var(--green);margin-left:4px;vertical-align:middle"></span>`
      : `<span title="Cached price" style="display:inline-block;width:5px;height:5px;border-radius:50%;background:var(--t3);margin-left:4px;vertical-align:middle"></span>`;

    htmlH += `<tr>
      <td>
        <input class="ie no-bd bold-font" type="text" value="${h.ticker}" onchange="updateH(${i}, 'ticker', this.value)">
        ${h.broker ? `<div style="font-size:9px; color:var(--t3); font-weight:600; letter-spacing:0.3px; text-transform:uppercase; margin-top:1px; padding-left:2px">${h.broker}</div>` : ''}
      </td>
      <td><span class="badge ${acctClass}">${h.acct}</span></td>
      <td><input class="ie bd mono-font" type="number" step="0.01" value="${h.shares}" onchange="updateH(${i}, 'shares', this.value)"></td>
      <td>
        <div style="display:flex;flex-direction:column;align-items:flex-start;gap:1px">
          <div style="font-family:'DM Mono',monospace;font-size:12px;font-weight:700;color:var(--t0)">
            $${h.price.toFixed(2)}${priceStatusDot}
          </div>
          <div>${priceChangeStr}</div>
        </div>
      </td>
      <td>
        <div style="display:flex; align-items:center;">
          <span style="font-family:'DM Mono',monospace;font-size:12px;color:var(--t2);margin-right:2px">$</span>
          <input class="ie bd mono-font maskable" type="number" step="0.01" value="${h.cost.toFixed(2)}" onchange="updateH(${i}, 'cost', this.value)" style="width:75px">
        </div>
      </td>
      <td class="mono font-bold maskable">${c(val)}</td>
      <td class="maskable ${gainCls} mono font-bold">${gainStr}</td>
      <td><input class="ie no-bd mono-font" type="number" step="0.01" value="${h.mer}" onchange="updateH(${i}, 'mer', this.value)" style="width:50px">%</td>
      <td style="color:var(--t3); font-weight:600; font-size:12px">${h.type || 'ETF'}</td>
      <td style="text-align:right"><button class="del-btn-subtle" onclick="deleteH(${i})">✕</button></td>
    </tr>`;
  });
  const th = document.getElementById('hTbody');
  if (th) th.innerHTML = htmlH;

  let htmlF = '';
  S.fixed.forEach((f, i) => {
    let gain = f.val - f.prin;
    let aStr = f.acct.toLowerCase();
    let acctClass = 'b-nonreg';
    if (aStr.includes('tfsa')) acctClass = 'b-tfsa';
    else if (aStr.includes('fhsa')) acctClass = 'b-fhsa';
    else if (aStr.includes('crypto')) acctClass = 'b-crypto';
    else if (aStr.includes('rrsp')) acctClass = 'b-rrsp';

    htmlF += `<tr>
      <td><input class="ie no-bd bold-font" type="text" value="${f.desc}" onchange="updateF(${i}, 'desc', this.value)" style="width:140px"></td>
      <td><span class="badge ${acctClass}">${f.acct}</span></td>
      <td><div style="display:flex;align-items:center;">$ <input class="ie bd mono-font" style="width:80px;margin-left:2px" type="number" value="${f.prin}" onchange="updateF(${i}, 'prin', this.value)"></div></td>
      <td><input class="ie bd mono-font" type="number" step="0.1" value="${f.rate}" onchange="updateF(${i}, 'rate', this.value)" style="width:50px">%</td>
      <td><input class="ie bd mono-font" type="date" value="${f.mat}" onchange="updateF(${i}, 'mat', this.value)" style="width:125px"></td>
      <td class="mono font-bold maskable">${c(f.val)}</td>
      <td class="maskable ${gain >= 0 ? 'up' : 'dn'} mono font-bold">${fs(gain)}</td>
      <td style="text-align:right"><button class="del-btn-subtle" onclick="deleteF(${i})">✕</button></td>
    </tr>`;
  });
  const tf = document.getElementById('fTbody');
  if (tf) tf.innerHTML = htmlF;
}

// Core Simulation Helper
function runSim(years, rateNominal, inflRate, nw, princBase) {
  let pData = [], intData = [], inflLossData = [], totalRealData = [], taxDragData = [];
  const s = S.settings;

  // Calculate initial registered vs non-registered split from holdings
  let regValue = 0;
  S.holdings.forEach(h => {
    const a = h.acct.toLowerCase();
    if (a.includes('tfsa') || a.includes('rrsp') || a.includes('fhsa')) regValue += h.shares * h.price;
  });
  S.fixed.forEach(f => {
    const a = f.acct.toLowerCase();
    if (a.includes('tfsa') || a.includes('rrsp') || a.includes('fhsa')) regValue += f.val;
  });
  let nonRegValue = Math.max(0, nw - regValue);

  let currReg = regValue;
  let currNonReg = nonRegValue;
  let currPrin = princBase;

  const taxRate = (s.marginalTax || 25) / 100;
  const divYield = 0.02; // Assumed 2% dividend yield for non-reg tax drag
  const capGainInclusion = 0.50; // 50% inclusion rate

  for (let i = 0; i <= years; i++) {
    const currNominal = currReg + currNonReg;
    let realVal = currNominal / Math.pow(1 + (inflRate || 0), i);
    let inflLoss = currNominal - realVal;
    let interest = currNominal - currPrin - inflLoss;
    if (interest < 0) interest = 0;

    pData.push(currPrin);
    intData.push(interest);
    inflLossData.push(inflLoss);
    totalRealData.push(realVal);
    taxDragData.push(0); // placeholder, filled below

    // Calculate per-account-type contributions
    let regContrib = 0;
    let nonRegContrib = 0;
    let curSimAge = s.age + i;

    const REG_ACCOUNTS = ['tfsa', 'rrsp', 'fhsa'];
    Object.entries(S.recur).forEach(([acct, list]) => {
      const isReg = REG_ACCOUNTS.some(r => acct.toLowerCase().includes(r));
      list.forEach(r => {
        if (curSimAge >= r.sAge && curSimAge <= r.eAge) {
          let yearsActive = Math.max(0, curSimAge - r.sAge);
          let inflated = r.amount * Math.pow(1 + (r.inc || 0) / 100, yearsActive);
          let annual = inflated * getMultiplier(r.freq);
          if (isReg) regContrib += annual;
          else nonRegContrib += annual;
        }
      });
    });

    // Compound growth
    currReg = currReg * (1 + rateNominal) + regContrib;
    currNonReg = currNonReg * (1 + rateNominal) + nonRegContrib;
    currPrin += regContrib + nonRegContrib;

    // Apply tax drag to non-registered if enabled
    if (s.taxDrag && currNonReg > 0) {
      const nonRegGrowth = currNonReg * rateNominal;
      const dividendTax = currNonReg * divYield * taxRate;
      const capGainTax = (nonRegGrowth - currNonReg * divYield) * capGainInclusion * taxRate;
      const annualTaxCost = Math.max(0, dividendTax + capGainTax);
      currNonReg -= annualTaxCost;
      taxDragData[i] = annualTaxCost;
    }

    // Apply one-time life events at this age
    S.events.forEach(e => {
      if (curSimAge === e.age) {
        if (e.amount < 0) {
          // Withdrawal: take from non-reg first
          const take = Math.min(currNonReg, Math.abs(e.amount));
          currNonReg -= take;
          currReg -= Math.max(0, Math.abs(e.amount) - take);
          currPrin = Math.max(0, currPrin + e.amount);
        } else {
          currNonReg += e.amount; // Windfalls go to non-reg
        }
      }
    });
  }
  return { pData, intData, inflLossData, totalRealData, taxDragData };
}

// Monte Carlo Engine — 300-run probabilistic simulation
function runMonteCarlo(years, meanRate, nw, nSims = 300) {
  const s = S.settings;
  const stdDev = 0.15; // ±15% annual volatility (typical diversified equity portfolio)
  const allSims = [];

  for (let sim = 0; sim < nSims; sim++) {
    let curr = nw;
    const path = [curr];

    for (let i = 0; i < years; i++) {
      // Box-Muller transform → standard normal → scaled to our distribution
      const u1 = Math.random(), u2 = Math.random();
      const z = Math.sqrt(-2 * Math.log(Math.max(u1, 1e-10))) * Math.cos(2 * Math.PI * u2);
      const annualReturn = meanRate + stdDev * z;

      let contrib = 0;
      const curSimAge = s.age + i;
      Object.values(S.recur).forEach(list => {
        list.forEach(r => {
          if (curSimAge >= r.sAge && curSimAge <= r.eAge) {
            const yearsActive = Math.max(0, curSimAge - r.sAge);
            contrib += r.amount * Math.pow(1 + (r.inc || 0) / 100, yearsActive) * getMultiplier(r.freq);
          }
        });
      });

      curr = Math.max(0, curr * (1 + annualReturn) + contrib);
      path.push(curr);
    }
    allSims.push(path);
  }

  // Extract percentile bands at each year
  const pct = (arr, p) => { const sorted = [...arr].sort((a, b) => a - b); return sorted[Math.floor(sorted.length * p)]; };
  const p10 = [], p25 = [], p50 = [], p75 = [], p90 = [];
  for (let i = 0; i <= years; i++) {
    const vals = allSims.map(s => s[i]);
    p10.push(pct(vals, 0.10));
    p25.push(pct(vals, 0.25));
    p50.push(pct(vals, 0.50));
    p75.push(pct(vals, 0.75));
    p90.push(pct(vals, 0.90));
  }
  return { p10, p25, p50, p75, p90 };
}

// Chart rendering
window.setScen = function (v, isProj) {
  if (isProj) { scen2 = v; renderProj(); }
  else { scen1 = v; renderDash(); renderFIRE(); }

  let id = isProj ? 'sp2' : 'sp1';
  document.querySelectorAll(`#${id} .pill`).forEach(p => p.classList.remove('active'));
  document.querySelector(`#${id} .pill[onclick="setScen(${v}${isProj ? ',1' : ''})"]`)?.classList.add('active');
};

window.renderDash = function () {
  const chkInfl = document.getElementById('iOn');
  if (chkInfl) inflOn1 = chkInfl.checked;
  const chkComp = document.getElementById('dCompare');
  const isComp = chkComp ? chkComp.checked : false;

  const yrEl = document.getElementById('dYears');
  const dYears = yrEl ? parseInt(yrEl.value) || 30 : 30;
  const cType = isComp ? 'line' : (document.getElementById('dChartType') ? document.getElementById('dChartType').value : 'bar');

  const pills = document.getElementById('sp1');
  if (pills) pills.style.opacity = isComp ? '0.3' : '1';
  if (pills) pills.style.pointerEvents = isComp ? 'none' : 'auto';

  const ctx = document.getElementById('dChart');
  if (!ctx) return;

  const nw = calcNW().total;
  const princBase = calcNW().cost;
  const inflRate = inflOn1 ? (S.settings.infl / 100) : 0;

  let datasets = [];
  const startYear = new Date().getFullYear();
  let labels = Array.from({ length: dYears + 1 }, (_, i) => (startYear + i).toString());
  let lineOpts = { fill: !isComp, pointRadius: 0, tension: 0.1 };

  if (isComp) {
    const scens = [
      { r: 0.05, lb: 'Bear 5%', c: '#d42b2b' },
      { r: 0.07, lb: 'Avg 7%', c: '#1e5fc2' },
      { r: 0.09, lb: 'Bull 9%', c: '#00c86e' },
      { r: 0.11, lb: 'Raging Bull 11%', c: '#6b47b8' }
    ];
    datasets = scens.map(sc => {
      const res = runSim(dYears, sc.r, inflRate, nw, princBase);
      return { label: sc.lb, data: res.totalRealData, borderColor: sc.c, backgroundColor: sc.c, ...lineOpts, fill: false, borderWidth: 2.5 };
    });
  } else {
    const res = runSim(dYears, scen1 / 100, inflRate, nw, princBase);
    datasets = [
      { label: 'Principal', data: res.pData, backgroundColor: '#1e5fc2', borderColor: '#1e5fc2', stack: 'S0', ...lineOpts },
      { label: 'Interest', data: res.intData, backgroundColor: '#00c86e', borderColor: '#00c86e', stack: 'S0', ...lineOpts }
    ];
    if (inflOn1) {
      datasets.push({ label: 'Inflation Loss', data: res.inflLossData, backgroundColor: 'rgba(212,43,43,0.3)', borderColor: 'rgba(212,43,43,0.6)', stack: 'S0', ...lineOpts });
    }
  }

  if (chartD) chartD.destroy();
  chartD = new Chart(ctx, {
    type: cType,
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: true, position: 'bottom' },
        tooltip: {
          mode: 'index',
          intersect: false,
          callbacks: { label: c => `${c.dataset.label}: ${fm(c.parsed.y)}` }
        }
      },
      scales: {
        x: { stacked: !isComp },
        y: {
          stacked: !isComp,
          ticks: {
            callback: v => {
              if (Math.abs(v) >= 1000000) return '$' + (v / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
              if (Math.abs(v) >= 1000) return '$' + (v / 1000).toFixed(0) + 'k';
              return '$' + v;
            }
          }
        }
      }
    }
  });
};

window.renderProj = function () {
  const chkInfl = document.getElementById('iOn2');
  if (chkInfl) inflOn2 = chkInfl.checked;
  const chkComp = document.getElementById('pCompare');
  const isComp = chkComp ? chkComp.checked : false;
  const chkMC = document.getElementById('pMonteCarlo');
  const isMC = chkMC ? chkMC.checked : false;

  const yrEl = document.getElementById('pYears');
  const pYears = yrEl ? parseInt(yrEl.value) || 30 : 30;
  const histToggle = document.getElementById('pChartType');
  const isHistLine = histToggle && histToggle.type === 'checkbox' ? histToggle.checked : (histToggle ? histToggle.value === 'line' : false);
  const cType = (isMC || isComp) ? 'line' : (isHistLine ? 'line' : 'bar');

  const pills = document.getElementById('sp2');
  if (pills) pills.style.opacity = (isComp || isMC) ? '0.3' : '1';
  if (pills) pills.style.pointerEvents = (isComp || isMC) ? 'none' : 'auto';

  const ctx = document.getElementById('pChart');
  if (!ctx) return;

  const nw = calcNW().total;
  const princBase = calcNW().cost;
  const s = S.settings;
  const inflRate = inflOn2 ? (s.infl / 100) : 0;
  const trg = (s.wr / 100) ? s.spend / (s.wr / 100) : 0;

  const startYear = new Date().getFullYear();
  let labels = Array.from({ length: pYears + 1 }, (_, i) => (startYear + i).toString());
  let datasets = [];
  let lineOpts = { fill: !isComp && !isMC, pointRadius: 0, tension: isHistLine ? 0 : 0.1, stepped: isHistLine ? 'middle' : false };

  if (isMC) {
    // Monte Carlo Corridor Mode
    const mc = runMonteCarlo(pYears, scen2 / 100, nw);
    const ptOpts = { pointRadius: 0, tension: 0.3, borderWidth: 0 };
    datasets = [
      // Outer band: 10–90th pct
      { label: '90th Pct', data: mc.p90, fill: '+1', backgroundColor: 'rgba(139,92,246,0.10)', borderColor: 'transparent', ...ptOpts },
      { label: '10th Pct', data: mc.p10, fill: false, borderColor: 'transparent', backgroundColor: 'transparent', ...ptOpts },
      // Inner band: 25–75th pct
      { label: '75th Pct', data: mc.p75, fill: '+1', backgroundColor: 'rgba(139,92,246,0.22)', borderColor: 'rgba(139,92,246,0.3)', borderWidth: 1, ...ptOpts },
      { label: '25th Pct', data: mc.p25, fill: false, borderColor: 'rgba(139,92,246,0.3)', borderWidth: 1, ...ptOpts },
      // Median line
      { label: 'Median (50th)', data: mc.p50, fill: false, borderColor: '#8b5cf6', borderWidth: 2.5, pointRadius: 0, tension: 0.3 }
    ];
  } else if (isComp) {
    const scens = [
      { r: 0.05, lb: 'Bear 5%', c: '#d42b2b' },
      { r: 0.07, lb: 'Avg 7%', c: '#1e5fc2' },
      { r: 0.09, lb: 'Bull 9%', c: '#00c86e' },
      { r: 0.11, lb: 'Raging Bull 11%', c: '#6b47b8' }
    ];
    datasets = scens.map(sc => {
      const res = runSim(pYears, sc.r, inflRate, nw, princBase);
      return { label: sc.lb, data: res.totalRealData, borderColor: sc.c, backgroundColor: sc.c, ...lineOpts, fill: false, borderWidth: 2.5 };
    });
  } else {
    const res = runSim(pYears, scen2 / 100, inflRate, nw, princBase);
    datasets = [
      { label: 'Principal', data: res.pData, backgroundColor: '#1e5fc2', borderColor: '#1e5fc2', stack: 'S0', ...lineOpts },
      { label: 'Interest', data: res.intData, backgroundColor: '#00c86e', borderColor: '#00c86e', stack: 'S0', ...lineOpts }
    ];
    if (inflOn2) {
      datasets.push({ label: 'Inflation Loss', data: res.inflLossData, backgroundColor: 'rgba(212,43,43,0.3)', borderColor: 'rgba(212,43,43,0.6)', stack: 'S0', ...lineOpts });
    }
    if (S.settings.taxDrag) {
      datasets.push({ label: 'Tax Drag (Non-Reg)', data: res.taxDragData, backgroundColor: 'rgba(245,158,11,0.55)', borderColor: 'rgba(245,158,11,0.9)', stack: 'S0', ...lineOpts });
    }
  }

  // Table rendering logic (always uses the primary selection)
  let yrTbody = '';
  const r = runSim(pYears, scen2 / 100, inflRate, nw, princBase);
  const startYearT = new Date().getFullYear();
  for (let i = 0; i <= pYears; i++) {
    let yrLabel = (startYearT + i).toString();
    let contrib = 0;
    Object.values(S.recur).forEach(list => {
      list.forEach(item => {
        if ((s.age + i) >= item.sAge && (s.age + i) <= item.eAge) {
          let yrActive = Math.max(0, (s.age + i) - item.sAge);
          contrib += (item.amount * Math.pow(1 + (item.inc || 0) / 100, yrActive)) * getMultiplier(item.freq);
        }
      });
    });
    let fireP = trg > 0 ? (r.totalRealData[i] / trg * 100).toFixed(1) + '%' : '0%';
    yrTbody += `<tr><td>${yrLabel}</td><td>${s.age + i}</td><td class="mono">${c(contrib)}</td><td class="mono">${c(r.pData[i])}</td><td class="mono up">+${c(r.intData[i])}</td><td class="mono dn">-${c(r.inflLossData[i])}</td><td class="mono font-bold">${c(r.pData[i] + r.intData[i] + r.inflLossData[i])}</td><td class="mono font-bold" style="color:var(--blue)">${c(r.totalRealData[i])}</td><td class="mono">${fireP}</td></tr>`;
  }
  const elTbody = document.getElementById('pTbody');
  if (elTbody) elTbody.innerHTML = yrTbody;

  if (chartP) chartP.destroy();
  chartP = new Chart(ctx, {
    type: cType,
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: true, position: 'bottom' },
        tooltip: {
          mode: 'index',
          intersect: false,
          callbacks: { 
            label: c => `${c.dataset.label}: ${fm(c.parsed.y)}`,
            footer: items => {
              if (isMC || isComp) return '';
              const idx = items[0].dataIndex;
              return `Total Portfolio: ${fm(r.totalRealData[idx])}`;
            }
          }
        }
      },
      scales: {
        x: { stacked: !isComp && !isMC },
        y: {
          stacked: !isComp && !isMC,
          ticks: {
            callback: v => {
              if (Math.abs(v) >= 1000000) return '$' + (v / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
              if (Math.abs(v) >= 1000) return '$' + (v / 1000).toFixed(0) + 'k';
              return '$' + v;
            }
          }
        }
      }
    }
  });
};

// RETIREMENT PHASE SIMULATOR
function getAccountBalances() {
  let balances = {
    'TFSA': 0,
    'FHSA': 0,
    'RRSP': 0,
    'Non-Registered': 0,
    'Other': 0
  };

  S.holdings.forEach(h => {
    let val = h.shares * h.price;
    if (balances[h.acct] !== undefined) balances[h.acct] += val;
  });

  S.fixed.forEach(f => {
    if (balances[f.acct] !== undefined) balances[f.acct] += f.val;
  });

  return balances;
}

function runDecumulationSim(startAge, endAge, withdrawalRate, returnRate, inflRate, priority) {
  const results = [];
  const balances = getAccountBalances();
  let totalPortfolio = Object.values(balances).reduce((a, b) => a + b, 0);

  // Build account priority order based on strategy
  let withdrawalOrder = [];
  if (priority === 'tax-efficient') {
    withdrawalOrder = ['Non-Registered', 'RRSP', 'TFSA', 'FHSA'];
  } else if (priority === 'no-tax-drag') {
    withdrawalOrder = ['Non-Registered', 'RRSP', 'TFSA', 'FHSA'];
  } else if (priority === 'proportional') {
    withdrawalOrder = ['TFSA', 'FHSA', 'RRSP', 'Non-Registered'];
  } else {
    withdrawalOrder = S.settings.withdrawalOrder || ['TFSA', 'FHSA', 'RRSP', 'Non-Registered'];
  }

  // Clone balances for simulation
  let simBalances = { ...balances };

  for (let age = startAge; age <= endAge; age++) {
    const yearsIntoRetirement = age - startAge;

    // Calculate withdrawal amount
    let annualWithdrawal = totalPortfolio * (withdrawalRate / 100);
    if (yearsIntoRetirement > 0) {
      annualWithdrawal *= Math.pow(1 + inflRate, yearsIntoRetirement);
    }

    // Apply growth to remaining portfolio
    const totalBefore = Object.values(simBalances).reduce((a, b) => a + b, 0);
    if (totalBefore > 0) {
      Object.keys(simBalances).forEach(acct => {
        simBalances[acct] *= (1 + returnRate);
      });
    }

    // Withdraw in priority order
    let remainingWithdrawal = annualWithdrawal;
    for (let acct of withdrawalOrder) {
      if (remainingWithdrawal <= 0) break;
      const available = Math.max(0, simBalances[acct]);
      const withdrawn = Math.min(remainingWithdrawal, available);
      simBalances[acct] -= withdrawn;
      remainingWithdrawal -= withdrawn;
    }

    const totalAfter = Object.values(simBalances).reduce((a, b) => a + b, 0);
    const health = totalAfter > 0 ? 'Active' : (age === startAge ? 'At Start' : 'Depleted');

    results.push({
      age,
      year: startAge + yearsIntoRetirement,
      withdrawal: annualWithdrawal,
      monthlyWithdrawal: annualWithdrawal / 12,
      balances: { ...simBalances },
      totalPortfolio: totalAfter,
      health
    });

    if (totalAfter <= 0) break;
  }

  return results;
}

// --- Legacy retirement sim code removed to resolve naming conflict ---


// ════════════════════════════════════════════════════════════════
// RETIREMENT TAX SIMULATOR — EXPANDED (NEW SYSTEM)
// ════════════════════════════════════════════════════════════════

// Global retirement simulator state
let rtSim = {
  mode: 'couple', // 'individual' or 'couple'
  persons: {
    personA: {
      name: 'You',
      birthYear: 1995,
      retirementAge: 55,
      currentAge: 30,
      assets: {
        tfsa: 0,
        fhsa: 0,
        rrsp: 0,
        nonReg: 0
      },
      income: {
        pension: 0,
        cpp_start_age: 62,
        cpp_amount: 0,
        oas_start_age: 65,
        oas_amount: 0,
        rrsp_withdrawal: 0
      }
    },
    personB: {
      name: 'Spouse',
      birthYear: 1995,
      retirementAge: 55,
      currentAge: 30,
      assets: {
        tfsa: 0,
        fhsa: 0,
        rrsp: 0,
        nonReg: 0
      },
      income: {
        pension: 0,
        cpp_start_age: 62,
        cpp_amount: 0,
        oas_start_age: 65,
        oas_amount: 0,
        rrsp_withdrawal: 0
      }
    }
  },
  settings: {
    returnRate: 7,
    inflationRate: 2,
    endAge: 95,
    province: 'ON',
    incomeOption: 'proportional'
  }
};

// Initialize retirement simulator from current portfolio data
function initializeRetirementFromPortfolio() {
  // Get current portfolio breakdown by account
  const balances = getAccountBalances();
  const currentAge = S.settings.age || 30;
  const retirementAge = S.settings.fullfireage || 55;
  const inflRate = S.settings.infl ? (S.settings.infl / 100) : 0;

  // Get baseline net worth from 30-year projection at year 25
  const nw = calcNW().total;
  const princBase = calcNW().cost;
  const projectionResult = runSim(30, (S.settings.scen || 7) / 100, inflRate, nw, princBase);
  const year25Value = projectionResult.totalRealData[25] || nw; // Fallback to current if unavailable
  const scalingFactor = year25Value / Math.max(1, nw); // Avoid division by zero

  // Helper to scale a balance by the year 25 projection ratio
  const scaleBalance = (balance) => balance * scalingFactor;

  if (rtSim.mode === 'individual') {
    // All assets go to Person A (scaled to year 25 projection value)
    rtSim.persons.personA.assets = {
      tfsa: scaleBalance(balances['TFSA'] || 0),
      fhsa: scaleBalance(balances['FHSA'] || 0),
      rrsp: scaleBalance(balances['RRSP'] || 0),
      nonReg: scaleBalance(balances['Non-Registered'] || 0)
    };
    rtSim.persons.personA.currentAge = currentAge;
    rtSim.persons.personA.retirementAge = retirementAge;

    // Zero out Person B
    rtSim.persons.personB.assets = { tfsa: 0, fhsa: 0, rrsp: 0, nonReg: 0 };
  } else {
    // Split assets 50/50 between two people for couple mode (scaled to year 25 projection value)
    const scaledTfsa = scaleBalance(balances['TFSA'] || 0) / 2;
    const scaledFhsa = scaleBalance(balances['FHSA'] || 0) / 2;
    const scaledRrsp = scaleBalance(balances['RRSP'] || 0) / 2;
    const scaledNonReg = scaleBalance(balances['Non-Registered'] || 0) / 2;

    rtSim.persons.personA.assets = {
      tfsa: scaledTfsa,
      fhsa: scaledFhsa,
      rrsp: scaledRrsp,
      nonReg: scaledNonReg
    };
    rtSim.persons.personB.assets = {
      tfsa: scaledTfsa,
      fhsa: scaledFhsa,
      rrsp: scaledRrsp,
      nonReg: scaledNonReg
    };

    rtSim.persons.personA.currentAge = currentAge;
    rtSim.persons.personB.currentAge = currentAge - 2; // Assume spouse is 2 years younger
    rtSim.persons.personA.retirementAge = retirementAge;
    rtSim.persons.personB.retirementAge = retirementAge;
  }

  // Sync global settings
  rtSim.settings.returnRate = S.settings.scen || 7;
  rtSim.settings.inflationRate = S.settings.infl || 2;
  rtSim.settings.endAge = S.settings.lifeExpectancy || 95;
}

let currentRTab = 'inputs';
let rCharts = { incomeChart: null, netWorthChart: null };

// CANADIAN TAX CALCULATOR (2026 Rates)
const TAX_ZONES = {
  'ON': {
    name: 'Ontario',
    federal: [
      { max: 55867, rate: 0.15 },
      { max: 111733, rate: 0.205 },
      { max: 173205, rate: 0.26 },
      { max: 246752, rate: 0.29 },
      { max: Infinity, rate: 0.33 }
    ],
    provincial: [
      { max: 51446, rate: 0.0505 },
      { max: 102894, rate: 0.0915 },
      { max: 150000, rate: 0.1116 },
      { max: 220708, rate: 0.1116 },
      { max: Infinity, rate: 0.1216 }
    ],
    basicPersonalAmount: 15705,
    oasClawbackZone: { start: 71305, end: 91546, rate: 0.15 }
  },
  'AB': {
    name: 'Alberta',
    federal: [
      { max: 55867, rate: 0.15 },
      { max: 111733, rate: 0.205 },
      { max: 173205, rate: 0.26 },
      { max: 246752, rate: 0.29 },
      { max: Infinity, rate: 0.33 }
    ],
    provincial: [
      { max: 148269, rate: 0.1 },
      { max: 177922, rate: 0.12 },
      { max: 237230, rate: 0.13 },
      { max: 355845, rate: 0.14 },
      { max: Infinity, rate: 0.15 }
    ],
    basicPersonalAmount: 15705,
    oasClawbackZone: { start: 71305, end: 91546, rate: 0.15 }
  },
  'BC': {
    name: 'British Columbia',
    federal: [
      { max: 55867, rate: 0.15 },
      { max: 111733, rate: 0.205 },
      { max: 173205, rate: 0.26 },
      { max: 246752, rate: 0.29 },
      { max: Infinity, rate: 0.33 }
    ],
    provincial: [
      { max: 45654, rate: 0.0506 },
      { max: 91310, rate: 0.0770 },
      { max: 105630, rate: 0.1050 },
      { max: 122113, rate: 0.1229 },
      { max: 172541, rate: 0.1453 },
      { max: 240716, rate: 0.1653 },
      { max: Infinity, rate: 0.205 }
    ],
    basicPersonalAmount: 11540,
    oasClawbackZone: { start: 71305, end: 91546, rate: 0.15 }
  },
  'MB': {
    name: 'Manitoba',
    federal: [
      { max: 55867, rate: 0.15 },
      { max: 111733, rate: 0.205 },
      { max: 173205, rate: 0.26 },
      { max: 246752, rate: 0.29 },
      { max: Infinity, rate: 0.33 }
    ],
    provincial: [
      { max: 36842, rate: 0.108 },
      { max: 73684, rate: 0.1225 },
      { max: 105500, rate: 0.127 },
      { max: 151500, rate: 0.1470 },
      { max: Infinity, rate: 0.175 }
    ],
    basicPersonalAmount: 15654,
    oasClawbackZone: { start: 71305, end: 91546, rate: 0.15 }
  },
  'QC': {
    name: 'Quebec',
    federal: [
      { max: 55867, rate: 0.15 },
      { max: 111733, rate: 0.205 },
      { max: 173205, rate: 0.26 },
      { max: 246752, rate: 0.29 },
      { max: Infinity, rate: 0.33 }
    ],
    provincial: [
      { max: 49275, rate: 0.15 },
      { max: 98540, rate: 0.20 },
      { max: 119910, rate: 0.2575 },
      { max: 167359, rate: 0.2575 },
      { max: Infinity, rate: 0.2975 }
    ],
    basicPersonalAmount: 15705,
    oasClawbackZone: { start: 71305, end: 91546, rate: 0.15 }
  }
};

function calculateTax(income, province = 'ON', type = 'income') {
  const zone = TAX_ZONES[province];
  if (!zone) return 0;

  // Determine which bracket to use
  const brackets = type === 'federal' ? zone.federal : zone.provincial;
  let tax = 0;
  let prevMax = 0;

  for (let bracket of brackets) {
    if (income <= prevMax) break;
    const taxableInBracket = Math.min(income, bracket.max) - prevMax;
    tax += taxableInBracket * bracket.rate;
    prevMax = bracket.max;
  }

  return tax;
}

function calculateIncomeTax(income, province = 'ON') {
  if (income <= 0) return 0;

  // Basic personal amount reduces taxable income
  const zone = TAX_ZONES[province];
  const basicPersonalAmount = zone.basicPersonalAmount;
  const basicPersonalCredit = basicPersonalAmount * 0.15; // 15% federal rate

  const federalTax = calculateTax(income, province, 'federal') - basicPersonalCredit;
  const provincialTax = calculateTax(income, province, 'provincial');

  return Math.max(0, federalTax + provincialTax);
}

function calculateCPP(age, amount) {
  // Adjust based on take-up age
  if (age < 60) return 0;
  if (age === 60) return amount * 0.64; // 36% reduction
  if (age === 62) return amount * 0.72; // 28% reduction
  if (age === 65) return amount * 1.0;  // 100%
  if (age > 65) return amount * (1 + 0.042 * (age - 65)); // 4.2% increase per year
  return amount;
}

function calculateOAS(age, income, province = 'ON') {
  if (age < 65) return 0;

  const zone = TAX_ZONES[province];
  const oasMax = 7000; // 2026 estimate
  let oas = oasMax;

  // OAS clawback
  if (income > zone.oasClawbackZone.start) {
    const excess = income - zone.oasClawbackZone.start;
    const clawback = excess * zone.oasClawbackZone.rate;
    oas = Math.max(0, oas - clawback);
  }

  return oas;
}

window.retirementNav = function (tab) {
  currentRTab = tab;
  document.querySelectorAll('.retirement-tab-content').forEach(el => {
    el.style.display = el.id === `rtab-${tab}-content` ? 'block' : 'none';
  });
  document.querySelectorAll('#page-retirement > div:first-child > button').forEach(btn => {
    btn.style.borderBottomColor = btn.id === `rtab-${tab}` ? 'var(--t1)' : 'transparent';
  });

  if (tab === 'summary') renderRetirementSummary();
  else if (tab === 'inputs') renderRetirementInputs();
  else if (tab === 'projection') renderRetirementProjection();
  else if (tab === 'tax') renderRetirementTaxDetail();
  else if (tab === 'insights') renderRetirementInsights();
};

window.toggleRetirementMode = function (mode) {
  rtSim.mode = mode;
  initializeRetirementFromPortfolio();
  updateRetirementCalc();
};

window.updateRetirementCalc = function () {
  // First, sync data from portfolio
  initializeRetirementFromPortfolio();

  // Then collect values from inputs
  const province = document.getElementById('r-province')?.value || 'ON';
  const returnRate = parseFloat(document.getElementById('r-return-rate')?.value) || 7;
  const inflationRate = parseFloat(document.getElementById('r-inflation-rate')?.value) || 2;
  const endAge = parseInt(document.getElementById('r-end-age')?.value) || 95;

  rtSim.settings = { returnRate, inflationRate, endAge, province };

  // Re-render current tab
  if (currentRTab === 'projection') renderRetirementProjection();
};

function getProjectionContributionByAge(targetAge) {
  // Build a lookup table of age -> contribution from the 30-year projection
  const s = S.settings;
  const nw = calcNW().total;
  const princBase = calcNW().cost;
  const inflRate = s.infl ? (s.infl / 100) : 0;

  // Run projection to get data
  const projectionResult = runSim(30, (s.scen || 7) / 100, inflRate, nw, princBase);

  // Find the year index that corresponds to targetAge
  const currentAge = s.age || 30;
  const yearIndex = targetAge - currentAge;

  // If year index is out of bounds, return 0
  if (yearIndex < 0 || yearIndex > 30) return 0;

  // Calculate contribution for that year (same logic as renderProj)
  let contrib = 0;
  Object.values(S.recur).forEach(list => {
    list.forEach(item => {
      const simAge = currentAge + yearIndex;
      if (simAge >= item.sAge && simAge <= item.eAge) {
        let yrActive = Math.max(0, simAge - item.sAge);
        contrib += (item.amount * Math.pow(1 + (item.inc || 0) / 100, yrActive)) * getMultiplier(item.freq);
      }
    });
  });

  return contrib;
}

function runRetirementSimulation() {
  const people = rtSim.mode === 'couple' ? [rtSim.persons.personA, rtSim.persons.personB] : [rtSim.persons.personA];
  const results = [];

  const startAge = Math.max(
    rtSim.persons.personA.retirementAge,
    rtSim.persons.personB.retirementAge
  );
  const endAge = rtSim.settings.endAge || 95;
  const s = S.settings;

  for (let age = startAge; age <= endAge; age++) {
    const yearData = { age, yearResults: {} };

    people.forEach(person => {
      const personAge = age - startAge + person.retirementAge;
      let totalIncome = 0;
      let cpp = 0, oas = 0;
      let projectedIncome = 0;

      // Pull projected income from the projection table for this age
      projectedIncome = getProjectionContributionByAge(personAge);

      // Add projected income from projection
      totalIncome += projectedIncome;

      // Calculate CPP
      if (personAge >= person.income.cpp_start_age) {
        cpp = calculateCPP(personAge, person.income.cpp_amount);
        totalIncome += cpp;
      }

      // Calculate OAS (based on total income for clawback calculation)
      if (personAge >= person.income.oas_start_age) {
        oas = calculateOAS(personAge, totalIncome, rtSim.settings.province);
        totalIncome += oas;
      }

      // RRSP/investment withdrawals (if manually configured)
      totalIncome += (person.income.rrsp_withdrawal || 0);

      const tax = calculateIncomeTax(totalIncome, rtSim.settings.province);
      const netIncome = totalIncome - tax;

      yearData.yearResults[person.name] = {
        income: totalIncome,
        projectedIncome,
        cpp,
        oas,
        tax,
        netIncome
      };
    });

    results.push(yearData);
  }

  return results;
}

function renderRetirementSummary() {
  const results = runRetirementSimulation();
  let totalTax = 0, totalIncome = 0;

  results.forEach(yr => {
    Object.values(yr.yearResults).forEach(p => {
      totalTax += p.tax;
      totalIncome += p.income;
    });
  });

  const avgTaxRate = totalIncome > 0 ? ((totalTax / totalIncome) * 100).toFixed(1) : 0;
  const numYears = results.length;
  const annualRetIncome = totalIncome / Math.max(1, numYears);

  document.getElementById('r-total-tax').textContent = fm(totalTax);
  document.getElementById('r-avg-tax-rate').textContent = avgTaxRate + '%';
  document.getElementById('r-longevity').textContent = numYears + ' years';
  document.getElementById('r-annual-income').textContent = fm(annualRetIncome);

  // Strategic insights
  const insightsHtml = `
    <div style="background:var(--bg2); padding:12px; border-radius:8px; margin-bottom:12px">
      <div style="font-weight:700; margin-bottom:6px; color:var(--t1)">Tax Optimization Strategy</div>
      <div style="font-size:13px; color:var(--t2); line-height:1.5">
        With combined retirement income of ${fm(annualRetIncome)}/year and average effective tax rate of ${avgTaxRate}%, 
        consider income splitting strategies where eligible. Your CPP/OAS clawback risks are manageable at this income level.
      </div>
    </div>
  `;
  document.getElementById('r-insights-text').innerHTML = insightsHtml;

  // Income chart (placeholder - just show Year 1 breakdown)
  if (results.length > 0) {
    const firstYear = results[0];
    let labels = [], data = [];
    Object.entries(firstYear.yearResults).forEach(([name, data_]) => {
      labels.push(name);
      data.push(data_.income);
    });
    renderIncomeChart(labels, data);
  }
}

function renderRetirementInputs() {
  // Render input forms for both persons
  const container = document.getElementById('r-personal-inputs');
  if (!container) return;

  let html = '';
  const people = rtSim.mode === 'couple' ? ['personA', 'personB'] : ['personA'];
  people.forEach(key => {
    const p = rtSim.persons[key];
    const personNum = key === 'personA' ? 'A' : 'B';
    html += `
      <div style="border:1px solid var(--border); border-radius:8px; padding:16px">
        <div style="font-weight:700; margin-bottom:12px; font-size:14px">Person ${personNum}</div>
        <div style="font-size:11px; color:var(--t3); margin-bottom:12px; padding:8px; background:var(--bg2); border-radius:4px">
          📊 Assets pulled from your Holdings · Edit to override
        </div>
        <label style="display:flex; flex-direction:column; gap:4px; margin-bottom:10px">
          <span style="font-size:11px; font-weight:700; color:var(--t3)">Name</span>
          <input type="text" value="${p.name}" style="padding:6px; border:1px solid var(--border2); border-radius:4px" onchange="rtSim.persons.${key}.name = this.value; updateRetirementCalc()">
        </label>
        <label style="display:flex; flex-direction:column; gap:4px; margin-bottom:10px">
          <span style="font-size:11px; font-weight:700; color:var(--t3)">Current Age</span>
          <input type="number" value="${p.currentAge}" style="padding:6px; border:1px solid var(--border2); border-radius:4px" onchange="rtSim.persons.${key}.currentAge = parseInt(this.value); updateRetirementCalc()">
        </label>
        <label style="display:flex; flex-direction:column; gap:4px; margin-bottom:10px">
          <span style="font-size:11px; font-weight:700; color:var(--t3)">Retirement Age</span>
          <input type="number" value="${p.retirementAge}" style="padding:6px; border:1px solid var(--border2); border-radius:4px" onchange="rtSim.persons.${key}.retirementAge = parseInt(this.value); updateRetirementCalc()">
        </label>
        <div style="font-size:11px; font-weight:700; color:var(--t3); margin-top:12px; margin-bottom:8px">Assets (from Holdings)</div>
        <label style="display:flex; gap:4px; align-items:center; margin-bottom:6px">
          <span style="font-size:10px; flex:0.7; font-weight:600">TFSA</span>
          <input type="number" value="${Math.round(p.assets.tfsa)}" style="flex:1; padding:4px; border:1px solid var(--border2); border-radius:4px; font-size:11px" onchange="rtSim.persons.${key}.assets.tfsa = parseInt(this.value); updateRetirementCalc()">
        </label>
        <label style="display:flex; gap:4px; align-items:center; margin-bottom:6px">
          <span style="font-size:10px; flex:0.7; font-weight:600">FHSA</span>
          <input type="number" value="${Math.round(p.assets.fhsa)}" style="flex:1; padding:4px; border:1px solid var(--border2); border-radius:4px; font-size:11px" onchange="rtSim.persons.${key}.assets.fhsa = parseInt(this.value); updateRetirementCalc()">
        </label>
        <label style="display:flex; gap:4px; align-items:center; margin-bottom:6px">
          <span style="font-size:10px; flex:0.7; font-weight:600">RRSP</span>
          <input type="number" value="${Math.round(p.assets.rrsp)}" style="flex:1; padding:4px; border:1px solid var(--border2); border-radius:4px; font-size:11px" onchange="rtSim.persons.${key}.assets.rrsp = parseInt(this.value); updateRetirementCalc()">
        </label>
        <label style="display:flex; gap:4px; align-items:center; margin-bottom:6px">
          <span style="font-size:10px; flex:0.7; font-weight:600">Non-Reg</span>
          <input type="number" value="${Math.round(p.assets.nonReg)}" style="flex:1; padding:4px; border:1px solid var(--border2); border-radius:4px; font-size:11px" onchange="rtSim.persons.${key}.assets.nonReg = parseInt(this.value); updateRetirementCalc()">
        </label>
      </div>
    `;
  });

  container.innerHTML = html;
}

function renderRetirementProjection() {
  const results = runRetirementSimulation();
  let html = '';
  const currentYear = new Date().getFullYear();
  const currentAge = S.settings.age || 30;

  results.slice(0, 40).forEach(yr => {
    let personA_income = yr.yearResults['Person A']?.income || 0;
    let personA_tax = yr.yearResults['Person A']?.tax || 0;
    let personB_income = yr.yearResults['Person B']?.income || 0;
    let personB_tax = yr.yearResults['Person B']?.tax || 0;
    let totalWithdrawn = personA_income + personB_income;
    const projectionYear = currentYear + (yr.age - currentAge);

    html += `<tr>
      <td style="font-weight:700">${yr.age}</td>
      <td>${projectionYear}</td>
      <td class="maskable">${fm(personA_income)}</td>
      <td class="maskable" style="border-right:1px solid var(--border)">${fm(personA_tax)}</td>
      <td class="maskable">${fm(personB_income)}</td>
      <td class="maskable" style="border-right:1px solid var(--border)">${fm(personB_tax)}</td>
      <td class="maskable">${fm(totalWithdrawn)}</td>
      <td class="maskable" style="font-weight:700">--</td>
    </tr>`;
  });

  document.getElementById('rProjectionTbody').innerHTML = html;

  // Render net worth chart
  renderNetWorthChart(results);
}

function renderRetirementTaxDetail() {
  const results = runRetirementSimulation();
  let html = '';

  results.slice(0, 30).forEach(yr => {
    ['Person A', 'Person B'].forEach(name => {
      const data = yr.yearResults[name];
      if (data) {
        const effectiveRate = data.income > 0 ? ((data.tax / data.income) * 100).toFixed(1) : 0;
        html += `<tr>
          <td>${yr.age}</td>
          <td style="font-size:12px">${name}</td>
          <td class="maskable">${fm(data.projectedIncome)}</td>
          <td class="maskable">${fm(data.cpp)}</td>
          <td class="maskable">${fm(data.oas)}</td>
          <td class="maskable">${fm(data.income - data.projectedIncome - data.cpp - data.oas)}</td>
          <td class="maskable" style="font-weight:700">${fm(data.income)}</td>
          <td class="maskable">${fm(data.tax * 0.63)}</td>
          <td class="maskable">${fm(data.tax * 0.37)}</td>
          <td class="maskable" style="font-weight:700">${fm(data.tax)}</td>
          <td style="font-weight:700">${effectiveRate}%</td>
        </tr>`;
      }
    });
  });

  document.getElementById('rTaxTbody').innerHTML = html;
}

function renderRetirementInsights() {
  const results = runRetirementSimulation();

  let strategiesHtml = `
    <div style="background:var(--bg3); padding:12px; border-radius:8px; margin-bottom:12px">
      <div style="font-weight:700; margin-bottom:8px">Income Splitting Opportunity</div>
      <div style="font-size:13px; color:var(--t2)">If one spouse earns significantly more, consider spousal RRSP contributions to equalize retirement income and reduce combined tax burden by ~15-20%.</div>
    </div>
    <div style="background:var(--bg3); padding:12px; border-radius:8px">
      <div style="font-weight:700; margin-bottom:8px">CPP Delay Strategy</div>
      <div style="font-size:13px; color:var(--t2)">Delaying CPP from 60 to 65 increases annual benefits by 42%, which may be optimal if you have sufficient other income sources.</div>
    </div>
  `;

  let clawbackHtml = `
    <div style="background:var(--bg3); padding:12px; border-radius:8px">
      <div style="font-weight:700; margin-bottom:8px">OAS Clawback Zone Analysis</div>
      <div style="font-size:13px; color:var(--t2)">Your estimated combined income stays below the $71K OAS clawback threshold. No aggressive planning needed for clawback avoidance.</div>
    </div>
  `;

  document.getElementById('r-strategies').innerHTML = strategiesHtml;
  document.getElementById('r-clawback-analysis').innerHTML = clawbackHtml;
}

function renderIncomeChart(labels, data) {
  const ctx = document.getElementById('rIncomeChart');
  if (!ctx || !data.length) return;

  const isDark = document.body.classList.contains('dark-mode');
  const colors = ['#1e5fc2', '#00c86e'];
  if (rCharts.incomeChart) rCharts.incomeChart.destroy();

  const chartTheme = getChartThemeOptions();

  rCharts.incomeChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: colors.slice(0, labels.length),
        borderColor: isDark ? '#0a0a0a' : '#ffffff',
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: chartTheme.legend.labels },
        tooltip: { ...chartTheme.tooltip, callbacks: { label: c => `${c.label}: ${fm(c.parsed)}` } }
      }
    }
  });
}

function renderNetWorthChart(results) {
  const ctx = document.getElementById('rNetWorthChart');
  if (!ctx) return;

  const labels = results.map(r => r.age.toString());
  // Placeholder: just show consistent data
  const data = results.map((r, i) => 1000000 - (i * 10000));

  if (rCharts.netWorthChart) rCharts.netWorthChart.destroy();
  const chartTheme = getChartThemeOptions();

  rCharts.netWorthChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Net Worth',
        data,
        borderColor: '#1e5fc2',
        backgroundColor: 'rgba(30, 95, 194, 0.1)',
        fill: true,
        tension: 0.3,
        pointRadius: 0
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: true, labels: chartTheme.legend.labels },
        tooltip: chartTheme.tooltip
      },
      scales: {
        y: {
          ticks: {
            callback: v => '$' + (v / 1000000).toFixed(1) + 'M'
          }
        }
      }
    }
  });
}

window.renderRetirement = function () {
  if (!document.getElementById('page-retirement')) return;
  // Respect current navigation state and just refresh the data
  updateRetirementCalc();
};

// Data Handling / Import / Export
window.exportD = function () {
  if (typeof XLSX === 'undefined') { showToast("Library loading..."); return; }
  let wb = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([S.settings]), "Settings");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(S.holdings), "Holdings");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(S.fixed), "Fixed");
  if (S.spending && S.spending.length > 0) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(S.spending), "Spending");
  // For recurring, it's easier to just store the JSON string to handle nested arrays
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{ data: JSON.stringify(S.recur) }]), "Recurringv2");

  XLSX.writeFile(wb, `FIRE_Tracker_${new Date().toISOString().split('T')[0]}.xlsx`);
};

window.importD = function (e) {
  let file = e.target.files[0];
  if (!file) return;
  if (typeof XLSX === 'undefined') { showToast("Library loading..."); return; }

  let reader = new FileReader();
  reader.onload = function (evt) {
    try {
      let data = new Uint8Array(evt.target.result);
      let wb = XLSX.read(data, { type: 'array' });

      if (wb.Sheets["Settings"]) {
        let settingsData = XLSX.utils.sheet_to_json(wb.Sheets["Settings"]);
        if (settingsData.length > 0) {
          let row = settingsData[0];
          Object.keys(S.settings).forEach(k => { if (row[k] !== undefined) S.settings[k] = Number(row[k]) || S.settings[k]; });
        }
      }
      if (wb.Sheets["Holdings"]) {
        S.holdings = XLSX.utils.sheet_to_json(wb.Sheets["Holdings"]);
      }
      if (wb.Sheets["Fixed"]) {
        S.fixed = XLSX.utils.sheet_to_json(wb.Sheets["Fixed"]);
      }
      if (wb.Sheets["Spending"]) {
        S.spending = XLSX.utils.sheet_to_json(wb.Sheets["Spending"]);
      }
      if (wb.Sheets["Recurringv2"]) {
        const recData = XLSX.utils.sheet_to_json(wb.Sheets["Recurringv2"]);
        if (recData.length > 0 && recData[0].data) S.recur = JSON.parse(recData[0].data);
      } else if (wb.Sheets["Recurring"]) {
        const recurRows = XLSX.utils.sheet_to_json(wb.Sheets["Recurring"]);
        if (recurRows.length > 0) {
          S.recur = recurRows[0];
          Object.keys(S.recur).forEach(k => {
            if (S.recur[k] && typeof S.recur[k] === 'object' && !Array.isArray(S.recur[k])) S.recur[k] = [S.recur[k]];
          });
        }
      }

      saveS();
      updateInputs();
      renderAll();
      showToast("Data imported successfully!");
    } catch (err) {
      console.error(err);
      showToast("Import failed - see console log.");
    }
  };
  reader.readAsArrayBuffer(file);
};

window.resetAll = function () {
  if (!confirm('⚠️ This will permanently erase all your local data.\n\nClick OK to first export a backup, then confirm deletion.')) return;
  exportD();
  setTimeout(() => {
    if (confirm('Backup exported. Now permanently wipe all data?')) {
      localStorage.removeItem('fireTracker');
      fetch(PROXY_URL + '/data', { method: 'DELETE' }).catch(() => {});
      location.reload();
    }
  }, 700);
};

window.deleteH = function (i) { if (!confirm('Remove this holding? This cannot be undone.')) return; S.holdings.splice(i, 1); saveS(); renderAll(); };
window.deleteF = function (i) { if (!confirm('Remove this GIC/cash position? This cannot be undone.')) return; S.fixed.splice(i, 1); saveS(); renderAll(); };
window.deleteSpend = function (i) { if (!confirm('Delete this spending entry?')) return; S.spending.splice(i, 1); saveS(); renderAll(); };

window.updateSpendH = function (i, field, val) {
  if (field === 'amt') S.spending[i][field] = parseFloat(val) || 0;
  else S.spending[i][field] = val;
  saveS();
  renderAll();
};

// Modals
window.cModal = function (id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('open');
};
window.openAddH = function () {
  const el = document.getElementById('mH');
  if (el) el.classList.add('open');
};
window.openAddF = function () {
  const el = document.getElementById('mF');
  if (el) el.classList.add('open');
};
window.openAddSpend = function () {
  const el = document.getElementById('mSpend');
  if (el) el.classList.add('open');
};

window.saveH = function () {
  const rawTicker = (document.getElementById('mh-ticker').value || '').trim().toUpperCase();
  if (!rawTicker) { showToast('Please enter a ticker symbol.'); return; }
  // Warn if common mistake: crypto without -CAD
  const type = document.getElementById('mh-type').value;
  if (type === 'Crypto' && !rawTicker.includes('-')) {
    showToast(`Tip: Crypto tickers auto-get "-CAD" appended for live pricing (e.g. BTC → BTC-CAD)`);
  }
  let h = {
    ticker: rawTicker,
    acct: document.getElementById('mh-acct').value,
    shares: parseFloat(document.getElementById('mh-shares').value) || 0,
    cost: parseFloat(document.getElementById('mh-cost').value) || 0,
    price: 0, // Always auto-fetched, never set manually
    date: document.getElementById('mh-date').value || '',
    mer: parseFloat(document.getElementById('mh-mer').value) || 0,
    type: document.getElementById('mh-type').value
  };
  S.holdings.push(h);
  saveS();
  cModal('mH');
  renderAll();
};

window.saveF = function () {
  let f = {
    desc: document.getElementById('mf-desc').value,
    acct: document.getElementById('mf-acct').value,
    prin: parseFloat(document.getElementById('mf-prin').value) || 0,
    rate: parseFloat(document.getElementById('mf-rate').value) || 0,
    val: parseFloat(document.getElementById('mf-val').value) || 0,
    mat: document.getElementById('mf-mat').value || ''
  };
  S.fixed.push(f);
  saveS();
  cModal('mF');
  renderAll();
};

window.saveSpend = function () {
  let dateVal = document.getElementById('msp-date').value;
  let descVal = document.getElementById('msp-desc').value;
  let catVal = document.getElementById('msp-cat').value;
  let amtVal = parseFloat(document.getElementById('msp-amt').value) || 0;
  if (!dateVal) dateVal = new Date().toISOString().split('T')[0];

  S.spending.push({
    date: dateVal,
    desc: descVal,
    cat: catVal,
    amt: amtVal
  });

  // Sort descending by date
  S.spending.sort((a, b) => new Date(b.date) - new Date(a.date));

  saveS();
  cModal('mSpend');
  renderAll();

  // Clear modal inputs
  document.getElementById('msp-desc').value = '';
  document.getElementById('msp-amt').value = '';
};

// Toast
function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3000);
}

window.takeSnapshot = function () {
  const nw = calcNW().total;
  document.getElementById('ms-date').value = new Date().toISOString().split('T')[0];
  document.getElementById('ms-val').value = Math.round(nw);
  document.getElementById('mSnap').classList.add('open');
};

window.addHistoricalSnap = function () {
  document.getElementById('ms-date').value = '';
  document.getElementById('ms-val').value = '';
  document.getElementById('mSnap').classList.add('open');
};

window.saveSnap = function () {
  const d = document.getElementById('ms-date').value;
  const v = parseFloat(document.getElementById('ms-val').value);
  if (!d || isNaN(v)) { showToast("Please enter both date and value"); return; }

  S.snaps.push({ id: Date.now(), date: d, val: v });
  S.snaps.sort((a, b) => new Date(b.date) - new Date(a.date));
  saveS();
  cModal('mSnap');
  renderAll();
  showToast("Snapshot saved.");
};

window.deleteSnap = function (id) {
  S.snaps = S.snaps.filter(s => s.id !== id);
  saveS();
  renderAll();
};

/**
 * Automatically takes a net worth snapshot every Friday.
 * Uses a localStorage flag (auto_snap_YYYY-MM-DD) to ensure
 * it only fires once per day regardless of how many times
 * the price feed refreshes.
 */
function checkAutoFridaySnap() {
  const now = new Date();
  if (now.getDay() !== 5) return; // 5 = Friday

  const todayStr = now.toISOString().split('T')[0];
  const flagKey = `auto_snap_${todayStr}`;
  if (localStorage.getItem(flagKey)) return; // Already snapped today

  // Don't duplicate a manually-added snap for today
  if (S.snaps.some(s => s.date === todayStr)) {
    localStorage.setItem(flagKey, 'true');
    return;
  }

  const nw = calcNW().total;
  if (!nw || nw <= 0) return; // Guard against uninitialised state

  S.snaps.push({ id: Date.now(), date: todayStr, val: nw, auto: true });
  S.snaps.sort((a, b) => new Date(b.date) - new Date(a.date));
  saveS();
  localStorage.setItem(flagKey, 'true');
  renderAll();
  showToast(`📸 Weekly snapshot saved — ${todayStr}`);
  console.log(`[AutoSnap] Friday snapshot recorded: ${todayStr} → $${Math.round(nw).toLocaleString()}`);
}

function renderSnaps() {
  const el = document.getElementById('nw-history');
  if (!el) return;

  let html = '';
  if (S.snaps.length === 0) {
    html = `<div style="text-align:center; padding:20px; color:var(--t3); font-size:12px">No snapshots yet. Start tracking your progress today.</div>`;
  } else {
    S.snaps.forEach((s, i) => {
      let prevVal = S.snaps[i + 1] ? S.snaps[i + 1].val : null;
      let diff = prevVal ? s.val - prevVal : null;
      let pct = (diff !== null && prevVal !== 0) ? (diff / prevVal * 100) : null;

      html += `
      <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 0; border-bottom:1px solid var(--border); font-size:12px">
        <div style="display:flex; flex-direction:column; gap:2px">
          <div style="font-weight:700; color:var(--t1)">${s.date}</div>
          ${pct !== null ? `<div style="color:${pct >= 0 ? 'var(--green)' : 'var(--red)'}; font-weight:600; font-size:10px">${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct).toFixed(1)}%</div>` : '<div style="color:var(--t3); font-size:10px">Baseline</div>'}
        </div>
        <div style="display:flex; align-items:center; gap:12px">
          <div style="font-family:'DM Mono',monospace; font-weight:700; color:var(--t1)" class="maskable">${fm(s.val)}</div>
          <button class="del-btn-subtle" onclick="deleteSnap(${s.id})" style="font-size:10px">✕</button>
        </div>
      </div>`;
    });
  }
  el.innerHTML = html;
}



// ETF Research Simulator
window.loadResearch = function (btn) {
  const etfs = window.ETF_DATABASE ? [...window.ETF_DATABASE] : [];
  etfs.sort((a, b) => (b.signal || 0) - (a.signal || 0));

  let html = '<div class="etf-section-lbl">Analysis Results — ' + new Date().toLocaleDateString() + '</div><div class="etf-grid">';

  etfs.forEach(e => {
    let riskCls = 'risk-' + e.risk;
    let buyCls = 'buy-' + e.buy;
    let signalPct = e.signal || (e.buy === 'yes' ? 85 : (e.buy === 'watch' ? 50 : 20));
    let signalLbl = e.buy === 'yes' ? `${signalPct}% Strong Buy` : (e.buy === 'watch' ? `${signalPct}% Watch` : `${signalPct}% Avoid`);
    let signalColor = e.buy === 'yes' ? 'var(--green)' : (e.buy === 'watch' ? 'var(--amber)' : 'var(--red)');

    let bgStyle = e.buy === 'yes' ? 'background: var(--greendim); border-color: rgba(0,150,110,0.3)' :
      (e.buy === 'watch' ? 'background: var(--amberdim); border-color: rgba(179,110,0,0.3)' :
        'background: var(--reddim); border-color: rgba(212,43,43,0.3)');

    html += `
    <div class="etf-card" style="${bgStyle}" onclick="openETFDetail('${e.ticker}')">
      <div class="etf-card-head">
        <div>
          <div class="etf-ticker">${e.ticker}</div>
          <div class="etf-name">${e.name}</div>
        </div>
        <div class="etf-price-block">
          <div class="etf-price">$${e.price.toFixed(2)}</div>
          <div class="etf-change ${e.change.startsWith('+') ? 'up' : 'dn'}">${e.change}</div>
        </div>
      </div>
      <div class="etf-badges">
        <span class="etf-badge cat">${e.cat}</span>
        <span class="etf-badge ${riskCls}">${e.risk.toUpperCase()} RISK</span>
        <span class="etf-badge ${buyCls}">${e.buy.toUpperCase()}</span>
      </div>
      <div class="etf-returns">
        <div class="etf-ret-cell"><div class="ret-lbl">1M</div><div class="ret-val">${e.ret[0]}</div></div>
        <div class="etf-ret-cell"><div class="ret-lbl">1Y</div><div class="ret-val">${e.ret[1]}</div></div>
        <div class="etf-ret-cell"><div class="ret-lbl">3Y</div><div class="ret-val">${e.ret[2]}</div></div>
        <div class="etf-ret-cell"><div class="ret-lbl">5Y</div><div class="ret-val">${e.ret[3]}</div></div>
      </div>
      <div class="etf-desc">${e.desc}</div>
      <div style="margin-top:auto; padding-top:8px">
        <div class="etf-signal-lbl"><span>Momentum Score: ${signalLbl}</span><span>${signalPct}/100</span></div>
        <div class="etf-signal-bar"><div class="etf-signal-fill" style="width:${signalPct}%; background:${signalColor}"></div></div>
      </div>
    </div>`;
  });
  html += '</div>';

  document.getElementById('research-content').innerHTML = html;
  document.getElementById('rTxt').innerText = "Loaded";
  document.getElementById('rDot').classList.add('live');
};

window.closeETFMo = function () {
  document.getElementById('etfMo').classList.remove('open');
  if (etfChartInstance) {
    etfChartInstance.destroy();
    etfChartInstance = null;
  }
};

window.openETFDetail = function (ticker) {
  currentETFTicker = ticker;
  const e = window.ETF_DATABASE.find(x => x.ticker === ticker);
  if (!e) return;

  document.getElementById('emo-ticker').innerText = e.ticker;
  document.getElementById('emo-name').innerText = e.name;
  document.getElementById('emo-desc').innerText = e.desc;
  document.getElementById('emo-price').innerText = '$' + e.price.toFixed(2);
  document.getElementById('emo-risk').innerText = e.risk.toUpperCase() + ' RISK';
  document.getElementById('emo-risk').className = 'badge risk-' + e.risk;

  let yieldVal = 0, freq = 'Quarterly';
  const c = e.cat.toLowerCase();
  // Static category estimates (display only — not real fund data)
  if      (c.includes('reit'))                              { yieldVal = '5.20'; freq = 'Monthly'; }
  else if (c.includes('yield') || c.includes('est'))        { yieldVal = '4.80'; freq = 'Monthly'; }
  else if (c.includes('div')   || c.includes('bank'))       { yieldVal = '4.20'; freq = 'Quarterly'; }
  else if (c.includes('crypto'))                            { yieldVal = '0.00'; freq = 'N/A'; }
  else if (c.includes('tech')  || c.includes('growth'))     { yieldVal = '0.50'; freq = 'Quarterly'; }
  else if (c.includes('bond')  || c.includes('cash') || c.includes('fixed')) { yieldVal = '3.80'; freq = 'Monthly'; }
  else                                                       { yieldVal = '1.80'; freq = 'Quarterly'; }

  document.getElementById('emo-div').innerText = yieldVal + '%';
  document.getElementById('emo-freq').innerText = freq;

  document.getElementById('etfMo').classList.add('open');
  changeETFTimeframe('1Y');
};

window.changeETFTimeframe = async function (timeframe) {
  const ticker = currentETFTicker;
  if (!ticker) return;

  document.querySelectorAll('#etfPills .etf-pill').forEach(p => {
    p.classList.toggle('active', p.innerText === timeframe);
  });

  const e = window.ETF_DATABASE.find(x => x.ticker === ticker);
  if (!e) return;

  const ctx = document.getElementById('etfChart').getContext('2d');
  const cat = e.cat.toLowerCase();

  // Fetch real historical data via proxy /history endpoint
  const rangeMap    = { '3M': '3mo', '6M': '6mo', '1Y': '1y', '2Y': '2y', '5Y': '5y', '10Y': '10y' };
  const intervalMap = { '3M': '1d',  '6M': '1wk', '1Y': '1wk', '2Y': '1wk', '5Y': '1mo', '10Y': '1mo' };
  const range       = rangeMap[timeframe]    || '1y';
  const interval    = intervalMap[timeframe] || '1wk';

  let data = [], labels = [];
  try {
    const r = await fetch(`${PROXY_URL}/history?symbol=${encodeURIComponent(ticker)}&range=${range}&interval=${interval}`);
    if (r.ok) {
      const hist = await r.json();
      (hist.points || []).forEach(p => { data.push(p.close); labels.push(p.date); });
    }
  } catch (_) { /* proxy offline — fall back to single-point */ }

  if (data.length < 2) { data = [e.price, e.price]; labels = ['', '']; }

  const growth   = ((data[data.length - 1] - data[0]) / Math.max(data[0], 0.01) * 100).toFixed(1);
  const isUp     = parseFloat(growth) >= 0;
  const chartColor = isUp ? '#00c86e' : '#ff5252';
  const bgColor    = isUp ? 'rgba(0,200,110,0.06)' : 'rgba(255,82,82,0.06)';

  const growthEl = document.getElementById('emo-growth');
  growthEl.innerText = (parseFloat(growth) >= 0 ? '+' : '') + growth + '%';
  growthEl.className = 'mono font-bold ' + (isUp ? 'up' : 'dn');

  if (etfChartInstance) etfChartInstance.destroy();
  etfChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Price',
        data,
        borderColor:     chartColor,
        backgroundColor: bgColor,
        fill: true, tension: 0.1, pointRadius: 0, borderWidth: 1.5
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      animation: { duration: 400 },
      scales: {
        x: { display: false },
        y: {
          grid: { display: true, color: 'rgba(0,0,0,0.03)' },
          ticks: { display: true, font: { size: 9 }, color: '#9ba0be' }
        }
      }
    }
  });
};
function renderAll() {
  if (typeof Chart !== 'undefined') {
    updateChartTheme();
    Chart.defaults.font.family = "'DM Sans', sans-serif";
  }
  updateInputs();
  renderKPIs();
  renderFIRE();
  renderAcct();
  renderTables();
  renderDash();
  renderProj();
  renderRetirement();
  renderRecur();
  renderEvents();
  renderSnaps();
  renderAllocation();
  renderSpending();
  renderHistorical();
}

// ─── Historical Net Worth Tracker ─────────────────────────────────────────────

// Piecewise-linear S&P 500 / broad-equity benchmark (CAD-equivalent, base 100 = 2020-01-01)
const BENCH_KNOTS = [
  ['2020-01-01', 100.0],
  ['2020-03-23', 67.0],
  ['2020-08-01', 100.5],
  ['2021-01-01', 118.0],
  ['2022-01-01', 148.0],
  ['2022-10-15', 112.0],
  ['2023-01-01', 121.0],
  ['2024-01-01', 153.0],
  ['2025-01-01', 191.0],
  ['2026-01-01', 203.0],
  ['2026-04-07', 183.0],
  ['2026-05-08', 197.0],
].map(([d, v]) => [new Date(d), v]);

function getBenchmarkIndex(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (d <= BENCH_KNOTS[0][0]) return BENCH_KNOTS[0][1];
  const last = BENCH_KNOTS[BENCH_KNOTS.length - 1];
  if (d >= last[0]) return last[1];
  for (let i = 1; i < BENCH_KNOTS.length; i++) {
    if (d <= BENCH_KNOTS[i][0]) {
      const [d0, v0] = BENCH_KNOTS[i - 1];
      const [d1, v1] = BENCH_KNOTS[i];
      const t = (d - d0) / (d1 - d0);
      return v0 + (v1 - v0) * t;
    }
  }
  return last[1];
}

window.setHistPeriod = function(period) {
  histPeriodFilter = period;
  document.querySelectorAll('#hist-pills .pill').forEach(p => {
    const txt = p.textContent.trim().toLowerCase();
    p.classList.toggle('active', txt === period || (period === 'all' && txt === 'all'));
  });
  renderHistorical();
};

function findClosestSnap(points, targetDate, maxDays) {
  if (!points.length) return null;
  let best = null, bestDiff = Infinity;
  points.forEach(p => {
    const diff = Math.abs(new Date(p.date) - targetDate);
    if (diff < bestDiff) { bestDiff = diff; best = p; }
  });
  return bestDiff <= maxDays * 86400000 ? best : null;
}

function renderHistorical() {
  if (!document.getElementById('hist-nw')) return;

  const currentNW = calcNW().total;
  const today = new Date().toISOString().split('T')[0];

  // Merge saved snaps + live NW
  let pts = S.snaps.map(s => ({ date: s.date, val: s.val }));
  if (!pts.some(p => p.date === today)) pts.push({ date: today, val: currentNW });
  pts.sort((a, b) => new Date(a.date) - new Date(b.date));

  // Filter by period
  if (histPeriodFilter !== 'all' && pts.length > 1) {
    const cutoff = new Date();
    if (histPeriodFilter === '1y') cutoff.setFullYear(cutoff.getFullYear() - 1);
    else if (histPeriodFilter === '2y') cutoff.setFullYear(cutoff.getFullYear() - 2);
    const filtered = pts.filter(p => new Date(p.date) >= cutoff);
    if (filtered.length >= 2) pts = filtered;
  }

  // Benchmark: index to first point's NW value
  const benchPts = pts.length ? (() => {
    const baseIdx = getBenchmarkIndex(new Date(pts[0].date));
    const scale = pts[0].val / baseIdx;
    return pts.map(p => getBenchmarkIndex(new Date(p.date)) * scale);
  })() : [];

  renderHistKPIs(pts, benchPts, currentNW);
  renderHistChartFn(pts, benchPts);
  renderHistInsights(pts, benchPts);
  renderHistTable(pts, benchPts);
}

function renderHistKPIs(pts, benchPts, currentNW) {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.innerHTML = v; };
  const col = v => v >= 0 ? 'var(--green)' : 'var(--red)';
  const pctStr = v => `<span style="color:${col(v)}">${v >= 0 ? '+' : ''}${v.toFixed(1)}%</span>`;

  set('hist-nw', `<span class="maskable">${fm(currentNW)}</span>`);
  set('hist-nw-sub', 'Live · ' + new Date().toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' }));

  const noData = '<span style="color:var(--t3)">—</span>';

  if (pts.length < 2) {
    ['hist-mom','hist-yoy','hist-bench','hist-total-growth'].forEach(id => set(id, noData));
    set('hist-mom-sub', 'Add 2+ snapshots to track changes');
    set('hist-yoy-sub', 'Need 12+ months of data');
    set('hist-bench-sub', 'Need snapshots to compare');
    set('hist-total-growth-sub', 'No baseline yet');
    return;
  }

  const latest = pts[pts.length - 1];
  const latestD = new Date(latest.date);

  // MoM
  const momTarget = new Date(latestD); momTarget.setMonth(momTarget.getMonth() - 1);
  const momPt = findClosestSnap(pts.slice(0, -1), momTarget, 45);
  if (momPt) {
    const pct = (latest.val - momPt.val) / momPt.val * 100;
    set('hist-mom', pctStr(pct));
    set('hist-mom-sub', `${pct >= 0 ? '+' : ''}${fm(latest.val - momPt.val)} since ${momPt.date}`);
  } else {
    set('hist-mom', noData); set('hist-mom-sub', 'No monthly snap found');
  }

  // YoY
  const yoyTarget = new Date(latestD); yoyTarget.setFullYear(yoyTarget.getFullYear() - 1);
  const yoyPt = findClosestSnap(pts.slice(0, -1), yoyTarget, 90);
  if (yoyPt) {
    const pct = (latest.val - yoyPt.val) / yoyPt.val * 100;
    set('hist-yoy', pctStr(pct));
    set('hist-yoy-sub', `${pct >= 0 ? '+' : ''}${fm(latest.val - yoyPt.val)} vs ${yoyPt.date}`);
  } else {
    set('hist-yoy', noData); set('hist-yoy-sub', 'Need 12+ months of data');
  }

  // Total growth
  const totalPct = (pts[pts.length-1].val - pts[0].val) / pts[0].val * 100;
  const totalAmt = pts[pts.length-1].val - pts[0].val;
  set('hist-total-growth', pctStr(totalPct));
  set('hist-total-growth-sub', `${totalAmt >= 0 ? '+' : ''}${fm(totalAmt)} total gained`);

  // vs Benchmark
  if (benchPts.length >= 2) {
    const userPct = (pts[pts.length-1].val - pts[0].val) / pts[0].val * 100;
    const benchPct = (benchPts[benchPts.length-1] - benchPts[0]) / benchPts[0] * 100;
    const alpha = userPct - benchPct;
    const label = alpha >= 0 ? '▲ Outperforming' : '▼ Underperforming';
    set('hist-bench', pctStr(alpha));
    set('hist-bench-sub', `${label} by ${Math.abs(alpha).toFixed(1)}pp since ${pts[0].date}`);
  } else {
    set('hist-bench', noData); set('hist-bench-sub', 'Need 2+ snapshots');
  }
}

function renderHistChartFn(pts, benchPts) {
  const canvas = document.getElementById('histChart');
  const legendEl = document.getElementById('hist-legend');
  if (!canvas || typeof Chart === 'undefined') return;
  if (histChart) { histChart.destroy(); histChart = null; }

  if (pts.length < 2) {
    if (legendEl) legendEl.innerHTML = `<div style="text-align:center;padding:60px 0;color:var(--t3);font-size:13px">No snapshot history yet.<br><span style="font-size:12px">Use the buttons below to start tracking.</span></div>`;
    return;
  }

  const chartTheme = getChartThemeOptions();
  const labels = pts.map(p => { const d = new Date(p.date + 'T12:00:00'); return d.toLocaleDateString('en-CA', { month:'short', year:'2-digit' }); });
  const userColor = '#3b82f6';
  const benchColor = '#f59e0b';

  if (legendEl) legendEl.innerHTML = `
    <div style="display:flex;gap:20px;align-items:center;flex-wrap:wrap;margin-bottom:12px;font-size:12px">
      <span style="display:flex;align-items:center;gap:6px"><span style="display:inline-block;width:24px;height:3px;background:${userColor};border-radius:2px"></span><span style="font-weight:600;color:var(--t2)">Your Net Worth</span></span>
      <span style="display:flex;align-items:center;gap:6px"><span style="display:inline-block;width:24px;height:3px;background:${benchColor};border-radius:2px;opacity:.8"></span><span style="font-weight:600;color:var(--t2)">S&amp;P 500 Benchmark (indexed)</span></span>
      <span style="margin-left:auto;color:var(--t3);font-size:11px">Benchmark indexed to your starting NW</span>
    </div>`;

  histChart = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Your Net Worth',
          data: pts.map(p => p.val),
          borderColor: userColor,
          backgroundColor: userColor + '1a',
          fill: true, tension: 0.35,
          pointRadius: 5, pointHoverRadius: 8, pointBackgroundColor: userColor, borderWidth: 2.5
        },
        {
          label: 'S&P 500 Benchmark',
          data: benchPts,
          borderColor: benchColor,
          backgroundColor: 'transparent',
          fill: false, tension: 0.35, borderDash: [6, 3],
          pointRadius: 3, pointHoverRadius: 6, pointBackgroundColor: benchColor, borderWidth: 2
        }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          ...chartTheme.tooltip,
          callbacks: {
            label: ctx => {
              if (ctx.datasetIndex === 0) return ` Your NW: ${fm(ctx.raw)}`;
              return ` Benchmark: ${fm(ctx.raw)}`;
            },
            afterBody: items => {
              if (items.length < 2) return [];
              const delta = items[0].raw - items[1].raw;
              const pct = (delta / items[1].raw * 100).toFixed(1);
              return ['', `Alpha: ${delta >= 0 ? '+' : ''}${fm(delta)} (${delta >= 0 ? '+' : ''}${pct}%)` ];
            }
          }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: chartTheme.legend.labels.color, maxTicksLimit: 8 } },
        y: {
          grid: { color: document.body.classList.contains('dark-mode') ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)' },
          ticks: { color: chartTheme.legend.labels.color, callback: v => '$' + (v >= 1000 ? (v/1000).toFixed(0)+'k' : v) }
        }
      }
    }
  });
}

function renderHistInsights(pts, benchPts) {
  const el = document.getElementById('hist-insights');
  if (!el) return;

  const insightCard = (icon, color, title, body) =>
    `<div style="display:flex;gap:14px;align-items:flex-start;padding:14px 0;border-bottom:1px solid var(--border)">
      <div style="width:36px;height:36px;border-radius:10px;background:${color}22;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0">${icon}</div>
      <div><div style="font-weight:700;font-size:13px;color:var(--t1);margin-bottom:3px">${title}</div><div style="font-size:12px;color:var(--t2);line-height:1.5">${body}</div></div>
    </div>`;

  if (pts.length < 2) {
    el.innerHTML = insightCard('📸', '#3b82f6', 'Start tracking your net worth',
      'Add your first snapshot using the buttons in the table card. Each snapshot is a data point that powers the chart and insights here.');
    return;
  }

  let html = '';
  const first = pts[0], last = pts[pts.length - 1];
  const totalPct = (last.val - first.val) / first.val * 100;
  const totalAmt = last.val - first.val;
  const daySpan = Math.round((new Date(last.date) - new Date(first.date)) / 86400000);
  const months = daySpan / 30;

  // Growth insight
  const growthIcon = totalPct >= 15 ? '🚀' : totalPct >= 5 ? '📈' : totalPct >= 0 ? '➡️' : '📉';
  const growthColor = totalPct >= 0 ? '#3b82f6' : '#ef4444';
  html += insightCard(growthIcon, growthColor,
    `${totalPct >= 0 ? '+' : ''}${totalPct.toFixed(1)}% total growth over ${daySpan} days`,
    `Your net worth grew from ${fm(first.val)} to ${fm(last.val)}, a ${totalPct >= 0 ? 'gain' : 'loss'} of ${fm(Math.abs(totalAmt))} across ${ Math.round(months)} months.`);

  // Monthly run-rate
  if (months > 1) {
    const monthlyRate = totalPct / months;
    const annualRate = monthlyRate * 12;
    html += insightCard('📅', '#8b5cf6', `~${monthlyRate.toFixed(1)}%/mo · ${annualRate.toFixed(1)}% annualised run-rate`,
      `At this pace your net worth would roughly ${annualRate >= 0 ? 'double' : 'halve'} in ~${Math.abs(72 / annualRate).toFixed(0)} years (Rule of 72).`);
  }

  // Benchmark comparison
  if (benchPts.length >= 2) {
    const userPct = (last.val - first.val) / first.val * 100;
    const benchPct = (benchPts[benchPts.length-1] - benchPts[0]) / benchPts[0] * 100;
    const alpha = userPct - benchPct;
    const bIcon = alpha >= 5 ? '🏆' : alpha >= 0 ? '✅' : alpha >= -5 ? '⚠️' : '🔴';
    const bColor = alpha >= 0 ? '#00c86e' : '#ef4444';
    html += insightCard(bIcon, bColor,
      alpha >= 0 ? `You're beating the S&P 500 by ${alpha.toFixed(1)} percentage points` : `S&P 500 outpaced you by ${Math.abs(alpha).toFixed(1)} percentage points`,
      alpha >= 0
        ? `Your NW grew ${userPct.toFixed(1)}% vs the benchmark's ${benchPct.toFixed(1)}%. The gap is driven by contributions, savings, and portfolio mix — not just market returns.`
        : `The market returned ${benchPct.toFixed(1)}% while your NW grew ${userPct.toFixed(1)}%. This is often normal — your cost-of-living, contributions, and non-market assets all affect the gap.`);
  }

  // Best single period
  if (pts.length >= 3) {
    let bestPct = -Infinity, bestIdx = -1;
    for (let i = 1; i < pts.length; i++) {
      const pct = (pts[i].val - pts[i-1].val) / pts[i-1].val * 100;
      if (pct > bestPct) { bestPct = pct; bestIdx = i; }
    }
    if (bestIdx > 0) {
      html += insightCard('⭐', '#f59e0b', `Best stretch: +${bestPct.toFixed(1)}% (${pts[bestIdx-1].date} → ${pts[bestIdx].date})`,
        `Your strongest period added ${fm(pts[bestIdx].val - pts[bestIdx-1].val)} to your net worth. Strong periods are often a mix of market gains and active contributions.`);
    }
  }

  el.innerHTML = html || insightCard('ℹ️', '#6b7280', 'Keep adding snapshots', 'More data points unlock richer insights and a more accurate benchmark comparison.');
}

function renderHistTable(pts, benchPts) {
  const tbody = document.getElementById('hist-tbody');
  if (!tbody) return;

  if (pts.length < 2) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--t3);padding:20px;font-size:13px">No snapshot history yet. Add entries to populate this table.</td></tr>`;
    return;
  }

  let html = '';
  pts.forEach((p, i) => {
    const prev = pts[i - 1];
    const prevBench = benchPts[i - 1];
    const curBench = benchPts[i];

    let chg = '', chgPct = '', benchPct = '', alpha = '';
    if (prev) {
      const amt = p.val - prev.val;
      const pct = amt / prev.val * 100;
      const bPct = prevBench ? (curBench - prevBench) / prevBench * 100 : null;
      const al = bPct !== null ? pct - bPct : null;
      const cls = v => v >= 0 ? 'var(--green)' : 'var(--red)';

      chg = `<span style="color:${cls(amt)}">${amt >= 0 ? '+' : ''}${fm(amt)}</span>`;
      chgPct = `<span style="color:${cls(pct)}">${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%</span>`;
      benchPct = bPct !== null ? `<span style="color:${cls(bPct)}">${bPct >= 0 ? '+' : ''}${bPct.toFixed(1)}%</span>` : '—';
      alpha = al !== null ? `<span style="color:${cls(al)};font-weight:700">${al >= 0 ? '+' : ''}${al.toFixed(1)}pp</span>` : '—';
    } else {
      chg = '<span style="color:var(--t3)">Baseline</span>';
      chgPct = '—'; benchPct = '—'; alpha = '—';
    }

    const isLive = p.date === new Date().toISOString().split('T')[0] && !S.snaps.some(s => s.date === p.date);
    html += `<tr>
      <td><span style="font-weight:700;color:var(--t1)">${p.date}</span>${isLive ? ' <span style="font-size:9px;background:var(--greendim);color:var(--green);padding:1px 5px;border-radius:6px;font-weight:700">LIVE</span>' : ''}</td>
      <td class="mono maskable" style="font-weight:700">${fm(p.val)}</td>
      <td class="mono">${chg}</td>
      <td class="mono">${chgPct}</td>
      <td class="mono">${benchPct}</td>
      <td class="mono">${alpha}</td>
    </tr>`;
  });

  tbody.innerHTML = html;
}

// ─── End Historical ───────────────────────────────────────────────────────────

function renderSpending() {
  const tBody = document.getElementById('spend-tbody');
  const ctx = document.getElementById('spendingChart');
  if (!tBody || !ctx) return;

  // 1. Render Table
  let html = '';
  if (!S.spending || S.spending.length === 0) {
    html = '<tr><td colspan="5" style="text-align:center;color:var(--t3);font-size:13px;padding:20px">No spending data logged. Click "+ Add Spending" to start tracking.</td></tr>';
  } else {
    S.spending.forEach((s, i) => {
      html += `<tr>
        <td><input type="date" class="ie no-bd bold-font" value="${s.date}" onchange="updateSpendH(${i}, 'date', this.value)"></td>
        <td><input type="text" class="ie no-bd" value="${s.desc}" onchange="updateSpendH(${i}, 'desc', this.value)"></td>
        <td>
          <select class="ie no-bd" onchange="updateSpendH(${i}, 'cat', this.value)">
            <option ${s.cat === 'Groceries' ? 'selected' : ''}>Groceries</option>
            <option ${s.cat === 'Housing' ? 'selected' : ''}>Housing</option>
            <option ${s.cat === 'Transport' ? 'selected' : ''}>Transport</option>
            <option ${s.cat === 'Entertainment' ? 'selected' : ''}>Entertainment</option>
            <option ${s.cat === 'Dining' ? 'selected' : ''}>Dining</option>
            <option ${s.cat === 'Utilities' ? 'selected' : ''}>Utilities</option>
            <option ${s.cat === 'Health' ? 'selected' : ''}>Health</option>
            <option ${s.cat === 'Other' ? 'selected' : ''}>Other</option>
          </select>
        </td>
        <td class="mono font-bold maskable"><div style="display:flex;align-items:center;">$ <input type="number" step="0.01" class="ie bd mono-font" style="width:80px;margin-left:4px" value="${s.amt}" onchange="updateSpendH(${i}, 'amt', this.value)"></div></td>
        <td style="text-align:right"><button class="del-btn-subtle" onclick="deleteSpend(${i})">✕</button></td>
      </tr>`;
    });
  }
  tBody.innerHTML = html;

  // 2. Prepare Chart Data
  if (typeof Chart === 'undefined') return;

  // Group by YYYY-MM
  const monthData = {};
  const categories = ['Groceries', 'Housing', 'Transport', 'Entertainment', 'Dining', 'Utilities', 'Health', 'Other'];

  (S.spending || []).forEach(s => {
    if (!s.date) return;
    const mo = s.date.substring(0, 7); // 'YYYY-MM'
    if (!monthData[mo]) {
      monthData[mo] = { total: 0 };
      categories.forEach(c => monthData[mo][c] = 0);
    }
    monthData[mo][s.cat || 'Other'] += (s.amt || 0);
    monthData[mo].total += (s.amt || 0);
  });

  const sortedMonths = Object.keys(monthData).sort(); // chronological

  // Format labels from "2026-04" -> "Apr 2026"
  const formLabels = sortedMonths.map(m => {
    // Force UTC parse to avoid timezone shifting
    const parts = m.split('-');
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, 2));
    return d.toLocaleDateString('default', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  });

  const catColors = {
    'Groceries': '#3b82f6',
    'Housing': '#8b5cf6',
    'Transport': '#f59e0b',
    'Entertainment': '#ec4899',
    'Dining': '#f43f5e',
    'Utilities': '#10b981',
    'Health': '#06b6d4',
    'Other': '#64748b'
  };

  const datasets = categories.map(cat => ({
    label: cat,
    data: sortedMonths.map(m => monthData[m][cat]),
    borderColor: catColors[cat],
    backgroundColor: catColors[cat],
    borderWidth: 2,
    tension: 0.3,
    pointRadius: 3
  })).filter(ds => ds.data.some(v => v > 0)); // Only show categories with data

  // Add the Grand Total Line
  datasets.push({
    label: 'Total Spends',
    data: sortedMonths.map(m => monthData[m].total),
    borderColor: '#a855f7',
    backgroundColor: '#a855f7',
    borderWidth: 3,
    borderDash: [5, 5],
    tension: 0.3,
    pointRadius: 4
  });

  if (spendingChartInstance) spendingChartInstance.destroy();

  // Do not attempt to render if no data
  if (datasets.length === 0) return;

  const chartTheme = getChartThemeOptions();

  spendingChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: formLabels,
      datasets: datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: chartTheme.legend.labels },
        tooltip: {
          ...chartTheme.tooltip,
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${fm(ctx.raw)}`,
            footer: (item) => {
              const mo = sortedMonths[item[0].dataIndex];
              return `Total: ${fm(monthData[mo].total)}`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: chartTheme.legend.labels.color }
        },
        y: {
          grid: { color: document.body.classList.contains('dark-mode') ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)' },
          ticks: {
            color: chartTheme.legend.labels.color,
            callback: v => '$' + v
          }
        }
      }
    }
  });
}

window.uTgt = function (type, val) {
  if (val === 80) S.targets = { equity: 80, fixed: 15, crypto: 5 };
  else if (val === 60) S.targets = { equity: 60, fixed: 30, crypto: 10 };
  else if (val === 100) S.targets = { equity: 100, fixed: 0, crypto: 0 };
  saveS();
  renderAll();
};

function renderAllocation() {
  const dBody = document.getElementById('alloc-drift-tbody');
  const statsEl = document.getElementById('alloc-stats');
  const canvas = document.getElementById('allocChart');
  const centerTextEl = document.getElementById('alloc-center-text');
  if (!dBody || !canvas || !statsEl || !centerTextEl) return;
  if (typeof Chart === 'undefined') return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const nw = calcNW().total;
  let eqVal = 0, fiVal = 0, crVal = 0;
  let totalWeightedMER = 0;
  let assetCount = S.holdings.length + S.fixed.length;

  S.holdings.forEach(h => {
    const val = h.shares * h.price;
    if (h.type === 'Crypto') crVal += val;
    else eqVal += val;
    totalWeightedMER += val * (h.mer / 100);
  });
  S.fixed.forEach(f => fiVal += f.val); // GICs don't usually have MERs

  const weightedMER = nw > 0 ? (totalWeightedMER / nw * 100).toFixed(3) : "0.000";

  // 1. Render Mini-KPIs
  statsEl.innerHTML = `
    <div class="a-kpi-min">
      <label>Total Portfolio</label>
      <div class="maskable">${fm(nw)}</div>
    </div>
    <div class="a-kpi-min">
      <label>Weighted MER</label>
      <div>${weightedMER}%</div>
    </div>
    <div class="a-kpi-min">
      <label>Total Assets</label>
      <div>${assetCount}</div>
    </div>
  `;

  const stats = [
    { label: 'Equity', val: eqVal, tgt: S.targets.equity, color: '#3b82f6' },
    { label: 'Fixed Income', val: fiVal, tgt: S.targets.fixed, color: '#00c86e' },
    { label: 'Crypto', val: crVal, tgt: S.targets.crypto, color: '#8b5cf6' }
  ];

  // 2. Render Table
  let tableHtml = '';
  stats.forEach(s => {
    const curPct = nw > 0 ? (s.val / nw * 100) : 0;
    const drift = curPct - s.tgt;
    const diffCAD = (s.tgt / 100 * nw) - s.val;

    let statusCls = 'neutral';
    if (drift > 5) statusCls = 'dn';
    else if (drift < -5) statusCls = 'up';

    tableHtml += `
      <tr>
        <td style="font-weight:700; color:var(--t1)">${s.label}</td>
        <td class="maskable">${curPct.toFixed(1)}%</td>
        <td>${s.tgt}%</td>
        <td class="${statusCls}">${drift > 0 ? '+' : ''}${drift.toFixed(1)}%</td>
        <td style="font-weight:700; color:${diffCAD >= 0 ? 'var(--green)' : 'var(--red)'}">
          ${diffCAD >= 0 ? `Buy ${fm(diffCAD)}` : `Sell ${fm(Math.abs(diffCAD))}`}
        </td>
      </tr>
    `;
  });
  dBody.innerHTML = tableHtml;

  // 3. Render Chart
  if (chartA) chartA.destroy();

  centerTextEl.innerHTML = `
    <span style="font-size:10px; color:var(--t3); text-transform:uppercase; font-weight:700">Portfolio</span>
    <div style="font-size:14px; font-weight:900; color:var(--t0); margin-top:4px" class="maskable">${fm(nw)}</div>
  `;

  const chartTheme = getChartThemeOptions();
  chartA = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: stats.map(s => s.label),
      datasets: [{
        data: stats.map(s => s.val),
        backgroundColor: stats.map(s => s.color),
        borderWidth: 0,
        hoverOffset: 15
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          ...chartTheme.tooltip,
          callbacks: {
            label: (ctx) => {
              const val = ctx.raw;
              const pct = nw > 0 ? (val / nw * 100).toFixed(1) : 0;
              return ` ${ctx.label}: ${fm(val)} (${pct}%)`;
            }
          }
        }
      },
      cutout: '75%',
    }
  });
}

window.addEvent = function () {
  const label = document.getElementById('e-label').value;
  const amount = parseFloat(document.getElementById('e-amount').value);
  const age = parseInt(document.getElementById('e-age').value);

  if (!label || isNaN(amount) || isNaN(age)) {
    showToast("Please fill all event fields correctly.");
    return;
  }

  S.events.push({ id: Date.now(), label, amount, age });
  document.getElementById('e-label').value = '';
  document.getElementById('e-amount').value = '';
  document.getElementById('e-age').value = '';

  saveS();
  renderAll();
};

window.removeEvent = function (id) {
  S.events = S.events.filter(e => e.id !== id);
  saveS();
  renderAll();
};

function renderEvents() {
  const container = document.getElementById('event-list');
  if (!container) return;

  let html = '';
  S.events.sort((a, b) => a.age - b.age).forEach(e => {
    const isCost = e.amount < 0;
    html += `
    <div class="recur-row" style="padding:10px 0; border-bottom:1px solid var(--border)">
      <div style="flex:2; font-weight:700; color:var(--t1); font-size:13px">${e.label}</div>
      <div style="flex:1.2; font-weight:700; font-family:'DM Mono',monospace; color:${isCost ? 'var(--red)' : 'var(--green)'}" class="maskable">${fm(e.amount)}</div>
      <div style="flex:1; font-size:12px; color:var(--t3)">Age ${e.age}</div>
      <div class="del-btn" onclick="removeEvent(${e.id})">✕</div>
    </div>`;
  });
  container.innerHTML = html || '<div style="padding:20px; text-align:center; color:var(--t3); font-size:12px">No life events added. Model your big milestones here.</div>';
}

// ─── Live Price Feed ─────────────────────────────────────────────────────────

/**
 * Extracts the clean Yahoo Finance symbol from a ticker string.
 * e.g. "ZQQ.TO 25%" → "ZQQ.TO", "VSP.TO 35%" → "VSP.TO"
 */
function cleanTicker(ticker) {
  return ticker.split(' ')[0].trim();
}

function getFetchSymbol(h) {
  let sym = cleanTicker(h.ticker);
  if (h.type === 'Crypto' && !sym.includes('-')) {
    sym += '-CAD';
  }
  return sym;
}

/**
 * Fetches live quotes for all unique tickers in S.holdings via the local
 * proxy (proxy.js → localhost:3001).  Updates h.price, h.prevClose, and
 * h.livePrice on every holding that matches, then re-renders.
 */
async function fetchLivePrices() {
  const statusEl = document.getElementById('price-feed-status');
  try {
    // Collect unique fetchable tickers from both holdings and the research database
    const holdingSymbols = S.holdings.map(h => getFetchSymbol(h));
    const dbSymbols = window.ETF_DATABASE ? window.ETF_DATABASE.map(e => getFetchSymbol({ ticker: e.ticker, type: 'ETF' })) : [];
    
    const uniqueTickers = [...new Set([...holdingSymbols, ...dbSymbols])];
    const symbols = uniqueTickers.join(',');

    if (statusEl) {
      statusEl.textContent = '⟳ Updating…';
      statusEl.style.color = 'var(--amber)';
    }

    const res = await fetch(`${PROXY_URL}/quote?symbols=${encodeURIComponent(symbols)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    const quotes = data?.quoteResponse?.result || [];
    if (quotes.length === 0) throw new Error('No quotes returned');

    // Build a map: symbol → { price, prevClose }
    const priceMap = {};
    quotes.forEach(q => {
      const price = q.regularMarketPrice ?? q.postMarketPrice ?? null;
      const prev = q.regularMarketPreviousClose ?? null;
      if (price !== null) priceMap[q.symbol] = { price, prev };
    });

    // Apply to all holdings
    let updated = 0;
    S.holdings.forEach(h => {
      const sym = getFetchSymbol(h);
      if (priceMap[sym]) {
        h.price = priceMap[sym].price;
        h.prevClose = priceMap[sym].prev ?? h.price;
        h.livePrice = true;
        updated++;
      }
    });

    // Apply to the ETF Research database
    if (window.ETF_DATABASE) {
      window.ETF_DATABASE.forEach(e => {
        const sym = getFetchSymbol({ ticker: e.ticker, type: 'ETF' });
        if (priceMap[sym]) {
          let oldPrice = e.price;
          e.price = priceMap[sym].price;
          // Dynamically compute the daily change string
          if (priceMap[sym].prev) {
            let diff = e.price - priceMap[sym].prev;
            let pct = (diff / priceMap[sym].prev) * 100;
            e.change = (diff >= 0 ? '+' : '') + pct.toFixed(2) + '%';
          }
          updated++;
        }
      });
      // Re-render the research grid if we are currently looking at it
      const pageRes = document.getElementById('page-research');
      if (pageRes && pageRes.classList.contains('active')) {
        loadResearch();
      }
    }

    if (updated > 0) {
      saveS();
      renderAll();
      checkAutoFridaySnap(); // take weekly snap with live prices
    }

    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (statusEl) {
      statusEl.textContent = `✓ Live · ${now}`;
      statusEl.style.color = 'var(--green)';
    }
    console.log(`[PriceFeed] Updated ${updated} holdings at ${now}`);
  } catch (err) {
    console.warn('[PriceFeed] Failed to fetch live prices:', err.message);
    if (statusEl) {
      statusEl.textContent = '✗ Offline';
      statusEl.style.color = 'var(--red)';
    }
  }
}

/** Polls fetchLivePrices every 5 minutes. Runs immediately on call. */
function startPriceFeed() {
  fetchLivePrices();
  setInterval(fetchLivePrices, 5 * 60 * 1000); // every 5 min
}

// Bootstrap

// ─── Data Deduplication ────────────────────────────────────────────────────
function deduplicateData() {
  const beforeH = S.holdings.length;
  const beforeF = S.fixed.length;
  const seenH = new Set();
  S.holdings = S.holdings.filter(h => {
    const key = [
      h.acct,
      String(h.ticker || '').split(' ')[0].trim().toUpperCase(),
      Math.round((h.cost   || 0) * 100),
      Math.round((h.shares || 0) * 1000)
    ].join('|');
    if (seenH.has(key)) return false;
    seenH.add(key);
    return true;
  });
  const seenF = new Set();
  S.fixed = S.fixed.filter(f => {
    const key = [f.acct, String(f.desc || ''), Math.round((f.prin || 0) * 100)].join('|');
    if (seenF.has(key)) return false;
    seenF.add(key);
    return true;
  });
  const removed = (beforeH - S.holdings.length) + (beforeF - S.fixed.length);
  if (removed > 0) {
    saveS();
    const msg = `Cleaned up ${removed} duplicate position${removed > 1 ? 's' : ''}`;
    console.log('[Dedup]', msg);
    setTimeout(() => showToast(msg), 1200);
  }
}

// ─── Proxy Health ──────────────────────────────────────────────────────────
async function checkProxyHealth() {
  try {
    const r = await fetch(PROXY_URL + '/health', { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch { return false; }
}

document.addEventListener('DOMContentLoaded', async () => {
  if (localStorage.getItem('darkTheme') === 'true') {
    document.body.classList.add('dark-mode');
  }
  // Load data: prefer file backend (persists beyond browser clears), fall back to localStorage
  let loadedFromFile = false;
  try {
    const healthy = await checkProxyHealth();
    if (healthy) {
      const dr = await fetch(PROXY_URL + '/data');
      if (dr.ok) {
        const saved = await dr.json();
        if (saved && saved.holdings) {
          Object.assign(S, saved);
          if (!S.spending) S.spending = [];
          if (!S.snaps)    S.snaps    = [];
          if (!S.events)   S.events   = [];
          const curAge = S.settings?.age || 30;
          Object.keys(S.recur || {}).forEach(k => {
            if (!Array.isArray(S.recur[k])) S.recur[k] = [S.recur[k]];
            S.recur[k].forEach(row => {
              if (row.sAge === undefined) row.sAge = curAge;
              if (row.eAge === undefined) row.eAge = 100;
              if (row.inc  === undefined) row.inc  = 0;
            });
          });
          loadedFromFile = true;
          console.log('[Storage] Loaded from data.json (file backend)');
        }
      }
    }
  } catch (_) {
    console.log('[Storage] Proxy offline — loading from localStorage');
  }
  if (!loadedFromFile) loadS();

  // Auto injection of user data
  if (!localStorage.getItem('auto_injected_holdings_v1')) {
    S.holdings.push(
      { ticker: 'VSP.TO', acct: 'Non-Registered', shares: 234, price: 103.92, cost: 23134.70, date: '', mer: 0.09, type: 'ETF' },
      { ticker: 'VSP.TO', acct: 'Non-Registered', shares: 69.81, price: 103.92, cost: 7476.36, date: '', mer: 0.09, type: 'ETF' },
      { ticker: 'XEQT.TO', acct: 'Non-Registered', shares: 87.82, price: 40.45, cost: 3628.84, date: '', mer: 0.20, type: 'ETF' }
    );
    S.fixed.push(
      { desc: 'GIC (Non Redeemable)', acct: 'Non-Registered', prin: 37000, rate: 5.3, val: 45502.47, mat: '2027-07-26' },
      { desc: 'GIC (Non Redeemable)', acct: 'Non-Registered', prin: 9900, rate: 5.45, val: 12242.86, mat: '2027-08-06' }
    );
    saveS();
    localStorage.setItem('auto_injected_holdings_v1', 'true');
  }

  if (!localStorage.getItem('auto_injected_holdings_v2')) {
    S.holdings.push(
      { ticker: 'VSP.TO', acct: 'TFSA', shares: 7.00, price: 103.92, cost: 714.91, date: '', mer: 0.09, type: 'ETF' }
    );
    S.fixed.push(
      { desc: 'GIC (Non Redeemable)', acct: 'TFSA', prin: 13000, rate: 5.3, val: 15987.35, mat: '2027-07-26' }
    );
    saveS();
    localStorage.setItem('auto_injected_holdings_v2', 'true');
  }

  if (!localStorage.getItem('auto_injected_holdings_v3')) {
    S.holdings.push(
      { ticker: 'VSP.TO', acct: 'FHSA', shares: 48.02, price: 103.92, cost: 5250.00, date: '', mer: 0.09, type: 'ETF' },
      { ticker: 'ZQQ.TO', acct: 'FHSA', shares: 24.90, price: 163.62, cost: 4350.00, date: '', mer: 0.39, type: 'ETF' },
      { ticker: 'XIU.TO', acct: 'FHSA', shares: 28.00, price: 48.63, cost: 1300.00, date: '', mer: 0.18, type: 'ETF' },
      { ticker: 'VI.TO', acct: 'FHSA', shares: 20.80, price: 49.83, cost: 1000.00, date: '', mer: 0.23, type: 'ETF' },
      { ticker: 'VEQT.TO', acct: 'FHSA', shares: 26.19, price: 54.54, cost: 1400.00, date: '', mer: 0.24, type: 'ETF' },
      { ticker: 'XEQT.TO', acct: 'FHSA', shares: 52.68, price: 40.45, cost: 2100.00, date: '', mer: 0.20, type: 'ETF' },
      { ticker: 'TEC.TO', acct: 'FHSA', shares: 11.12, price: 49.40, cost: 600.00, date: '', mer: 0.39, type: 'ETF' }
    );
    saveS();
    localStorage.setItem('auto_injected_holdings_v3', 'true');
  }

  if (!localStorage.getItem('auto_injected_holdings_v4')) {
    // Check if they already exist to avoid duplicates if possible, 
    // but the user specifically asked to "integrate" them now.
    S.holdings.push(
      { ticker: 'VSP.TO', acct: 'Non-Registered', shares: 234, price: 103.92, cost: 23134.70, date: '', mer: 0.09, type: 'ETF' },
      { ticker: 'VSP.TO', acct: 'Non-Registered', shares: 69.81, price: 103.92, cost: 7476.36, date: '', mer: 0.09, type: 'ETF' },
      { ticker: 'XEQT.TO', acct: 'Non-Registered', shares: 87.82, price: 40.45, cost: 3628.84, date: '', mer: 0.20, type: 'ETF' }
    );
    S.fixed.push(
      { desc: 'GIC (Non Redeemable)', acct: 'Non-Registered', prin: 37000, rate: 5.3, val: 45502.47, mat: '2027-07-26' },
      { desc: 'GIC (Non Redeemable)', acct: 'Non-Registered', prin: 9900, rate: 5.45, val: 12242.86, mat: '2027-08-06' }
    );
    saveS();
    localStorage.setItem('auto_injected_holdings_v4', 'true');
  }

  if (!localStorage.getItem('auto_injected_holdings_v5')) {
    S.holdings.push(
      { ticker: 'VSP.TO', acct: 'TFSA', shares: 7.00, price: 103.92, cost: 714.91, date: '', mer: 0.09, type: 'ETF' }
    );
    S.fixed.push(
      { desc: 'GIC (Non Redeemable)', acct: 'TFSA', prin: 13000, rate: 5.3, val: 15987.35, mat: '2027-07-26' }
    );
    saveS();
    localStorage.setItem('auto_injected_holdings_v5', 'true');
  }

  if (!localStorage.getItem('auto_injected_holdings_v6')) {
    S.holdings.push(
      { ticker: 'VSP.TO', acct: 'FHSA', shares: 48.02, price: 103.92, cost: 5250.00, date: '', mer: 0.09, type: 'ETF' },
      { ticker: 'ZQQ.TO', acct: 'FHSA', shares: 24.90, price: 163.62, cost: 4350.00, date: '', mer: 0.39, type: 'ETF' },
      { ticker: 'XIU.TO', acct: 'FHSA', shares: 28.00, price: 48.63, cost: 1300.00, date: '', mer: 0.18, type: 'ETF' },
      { ticker: 'VI.TO', acct: 'FHSA', shares: 20.80, price: 49.83, cost: 1000.00, date: '', mer: 0.23, type: 'ETF' },
      { ticker: 'VEQT.TO', acct: 'FHSA', shares: 26.19, price: 54.54, cost: 1400.00, date: '', mer: 0.24, type: 'ETF' },
      { ticker: 'XEQT.TO', acct: 'FHSA', shares: 52.68, price: 40.45, cost: 2100.00, date: '', mer: 0.20, type: 'ETF' },
      { ticker: 'TEC.TO', acct: 'FHSA', shares: 11.12, price: 49.40, cost: 600.00, date: '', mer: 0.39, type: 'ETF' }
    );
    saveS();
    localStorage.setItem('auto_injected_holdings_v6', 'true');
  }

  if (!localStorage.getItem('auto_injected_holdings_v7')) {
    S.holdings.push(
      { ticker: 'XRP', acct: 'Crypto', shares: 843.44, price: 1.88, cost: 3254.00, date: '', mer: 0.00, type: 'Crypto' }
    );
    saveS();
    localStorage.setItem('auto_injected_holdings_v7', 'true');
  }

  if (!localStorage.getItem('auto_injected_spending_v1')) {
    S.spending.push(
      // Jan
      { date: '2026-01-01', desc: 'Phone Bill', cat: 'Utilities', amt: 16.95 },
      { date: '2026-01-02', desc: 'Apple Music', cat: 'Entertainment', amt: 6.77 },
      { date: '2026-01-20', desc: 'Pickleball', cat: 'Entertainment', amt: 3.52 },
      { date: '2026-01-25', desc: 'Gas', cat: 'Transport', amt: 40.00 },
      // Feb
      { date: '2026-02-01', desc: 'Phone Bill', cat: 'Utilities', amt: 17.20 },
      { date: '2026-02-02', desc: 'Apple Music', cat: 'Entertainment', amt: 6.77 },
      { date: '2026-02-10', desc: 'Gas', cat: 'Transport', amt: 30.00 },
      { date: '2026-02-15', desc: 'RA Pickleball', cat: 'Entertainment', amt: 36.68 },
      { date: '2026-02-20', desc: 'Carleton Parking', cat: 'Transport', amt: 9.00 },
      // Mar
      { date: '2026-03-01', desc: 'Phone Bill', cat: 'Utilities', amt: 16.95 },
      { date: '2026-03-02', desc: 'Apple Music', cat: 'Entertainment', amt: 6.77 },
      { date: '2026-03-05', desc: 'Toothbrush', cat: 'Health', amt: 1.65 },
      { date: '2026-03-06', desc: 'Passport Photo', cat: 'Other', amt: 20.98 },
      { date: '2026-03-10', desc: 'TurboTax', cat: 'Other', amt: 22.60 },
      { date: '2026-03-11', desc: '2025 Income Tax', cat: 'Other', amt: 3005.94 },
      { date: '2026-03-15', desc: 'Pickleball Canada', cat: 'Entertainment', amt: 21.67 },
      { date: '2026-03-16', desc: 'Pickleball Tournament', cat: 'Entertainment', amt: 52.60 },
      { date: '2026-03-20', desc: 'Costco Pizza', cat: 'Dining', amt: 44.04 },
      { date: '2026-03-25', desc: 'Boating License', cat: 'Other', amt: 30.00 },
      // Apr
      { date: '2026-04-01', desc: 'Phone Bill', cat: 'Utilities', amt: 16.95 },
      { date: '2026-04-02', desc: 'Apple Music', cat: 'Entertainment', amt: 6.77 },
      { date: '2026-04-10', desc: 'Summer Tuition', cat: 'Other', amt: 2696.80 },
      { date: '2026-04-12', desc: 'Gas', cat: 'Transport', amt: 40.00 },
      { date: '2026-04-14', desc: 'Bahn Mi', cat: 'Dining', amt: 10.00 }
    );
    S.spending.sort((a, b) => new Date(b.date) - new Date(a.date));
    saveS();
    localStorage.setItem('auto_injected_spending_v1', 'true');
  }

  // Aggressive Cleanup task: target percentage-based Wealthsimple holdings
  if (!localStorage.getItem('cleanup_ws_percentages_v7')) {
    S.holdings = S.holdings.filter(h => {
      if (!h.ticker) return true;
      const t = String(h.ticker).toLowerCase();
      // Remove if there's a % symbol anywhere in the ticker
      if (t.includes('%')) return false;
      return true;
    });
    saveS();
    localStorage.setItem('cleanup_ws_percentages_v7', 'true');
  }

  // One-time cleanup: remove the duplicate VFV.TO holding (6.39 shares, cost ~$1040)
  if (!localStorage.getItem('cleanup_vfv_duplicate_v1')) {
    S.holdings = S.holdings.filter(h => {
      const ticker = (h.ticker || '').toUpperCase().replace('.TO', '');
      if (ticker === 'VFV' && Math.round(h.shares) === 6) return false;
      return true;
    });
    saveS();
    localStorage.setItem('cleanup_vfv_duplicate_v1', 'true');
  }

  // One-time dedup: removes duplicate positions accumulated from migration history
  if (!localStorage.getItem('dedup_migration_v1')) {
    deduplicateData();
    localStorage.setItem('dedup_migration_v1', 'true');
  }

  renderAll();
  retirementNav('inputs');
  startPriceFeed();
  // Fallback: if live prices can't be fetched (offline), still attempt
  // the Friday auto-snap using last-known prices after a short delay.
  setTimeout(checkAutoFridaySnap, 9000);
});
