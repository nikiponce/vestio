/* Portfolio value chart with Chart.js */
window.Charts = (function () {
    let chart = null;
  let last = null;

  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const $ = (id) => document.getElementById(id);
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  /** Earliest date (ISO) to show for a range filter, or null for all. */
  function cutoff(range) {
    const now = new Date();
    if (range === 'year') return `${now.getFullYear()}-01-01`;
    const months = { '12m': 12, '6m': 6, '3m': 3 }[range];
    return months ? iso(new Date(now.getFullYear(), now.getMonth() - months, now.getDate())) : null;
  }

  /** Applies the period and grouping filters to the series (sorted by date). */
  function filter(series) {
    let pts = series;
    if (($('c-group') || {}).value === 'month') {
      const byMonth = new Map();
      pts.forEach(p => byMonth.set(p.date.slice(0, 7), p)); // last point of each month
      pts = [...byMonth.values()];
    }
    const from = cutoff(($('c-range') || {}).value);
    return from ? pts.filter(p => p.date >= from) : pts;
  }

  /** Vertical gradient fill, from the color down to transparent. */
  function gradient(hex, alpha) {
    return (ctx) => {
      const { chart: c } = ctx;
      if (!c.chartArea) return hex + '22';
      const g = c.ctx.createLinearGradient(0, c.chartArea.top, 0, c.chartArea.bottom);
      g.addColorStop(0, hex + Math.round(alpha * 255).toString(16).padStart(2, '0'));
      g.addColorStop(1, hex + '00');
      return g;
    };
  }

  function render(valueSeries, fmt) {
    last = [valueSeries, fmt];
    if (typeof Chart === 'undefined') return;
    Chart.defaults.color = css('--muted');
    Chart.defaults.borderColor = css('--line');
    Chart.defaults.maintainAspectRatio = false;
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;

    const VALUE = css('--c-value'), CAPITAL = css('--c-capital');
    const pts = filter(valueSeries);
    const dots = pts.length <= 60;
    const datasets = [];
    if ($('c-value').checked) {
      datasets.push({ label: 'Valor estimado', data: pts.map(p => p.value), borderColor: VALUE, backgroundColor: gradient(VALUE, 0.22), fill: true, borderWidth: 2, tension: 0, pointRadius: dots ? 3 : 0, pointBackgroundColor: '#fff', pointBorderColor: VALUE, pointBorderWidth: 2 });
    }
    if ($('c-capital').checked) {
      datasets.push({ label: 'Capital invertido', data: pts.map(p => p.capital), borderColor: CAPITAL, backgroundColor: gradient(CAPITAL, 0.3), fill: true, borderWidth: 2, pointRadius: 0, stepped: true });
    }

    if (chart) chart.destroy();
    chart = new Chart($('g-value'), {
      type: 'line',
      data: { labels: pts.map(p => p.date), datasets },
      options: {
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: false }, // the colored checkboxes above act as the legend
           tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt.money(c.parsed.y)}` } } },
        scales: { x: { grid: { display: false }, border: { display: false } }, y: { beginAtZero: true, border: { display: false }, grid: { color: css('--grid') }, ticks: { callback: (v) => fmt.money(v) } } },
      },
    });
  }

  /** Redraws with the current theme's colors or filters. */
  function refresh() { if (last) render(...last); }

  function init() {
    const IDS = ['c-range', 'c-group', 'c-value', 'c-capital'];
    const KEY = 'vestio.chartOptions';
    const val = (el) => el.type === 'checkbox' ? el.checked : el.value;
    // Restore the saved options before wiring listeners
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { /* no storage */ }
    IDS.forEach(id => {
      const el = $(id);
      if (!(id in saved)) return;
      if (el.type === 'checkbox') el.checked = saved[id] === true;
      else {
        el.value = String(saved[id]);
        // Sync the pill group bound to this hidden input; ignore values that match no pill
        const group = document.querySelector('.pills[data-for="' + id + '"]');
        const btns = group ? [...group.querySelectorAll('button')] : [];
        if (btns.some(b => b.dataset.v === el.value)) btns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === el.value)));
        else el.value = '';
      }
    });
    IDS.forEach(id => $(id).addEventListener('change', () => {
      const o = {};
      IDS.forEach(k => { o[k] = val($(k)); });
      try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* no storage */ }
      refresh();
    }));
    // Pill groups drive a hidden input (same id/value contract as the old selects)
    document.querySelectorAll('.pills[data-for]').forEach(group => {
      group.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        group.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        const input = $(group.dataset.for);
        input.value = b.dataset.v;
        input.dispatchEvent(new Event('change'));
      });
    });
  }

  return { render, refresh, init };
})();
