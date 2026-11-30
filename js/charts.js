/* Portfolio value chart with Chart.js */
window.Charts = (function () {
  const GREEN = '#16a34a', BLUE = '#2563eb';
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

  function render(valueSeries, fmt) {
    last = [valueSeries, fmt];
    if (typeof Chart === 'undefined') return;
    Chart.defaults.color = css('--muted');
    Chart.defaults.borderColor = css('--line');
    Chart.defaults.maintainAspectRatio = false;

    const pts = filter(valueSeries);
    const datasets = [];
    if ($('c-value').checked) {
      datasets.push({ label: 'Valor estimado', data: pts.map(p => p.value), borderColor: GREEN, backgroundColor: GREEN + '22', fill: true, pointRadius: 3, tension: 0.2 });
    }
    if ($('c-capital').checked) {
      datasets.push({ label: 'Capital invertido', data: pts.map(p => p.capital), borderColor: BLUE, borderDash: [6, 4], pointRadius: 0, stepped: true });
    }

    if (chart) chart.destroy();
    chart = new Chart($('g-value'), {
      type: 'line',
      data: { labels: pts.map(p => p.date), datasets },
      options: {
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt.money(c.parsed.y)}` } } },
        scales: { y: { beginAtZero: true, ticks: { callback: (v) => fmt.money(v) } } },
      },
    });
  }

  /** Redraws with the current theme's colors or filters. */
  function refresh() { if (last) render(...last); }

  function init() {
    ['c-range', 'c-group', 'c-value', 'c-capital'].forEach(id => $(id).addEventListener('change', refresh));
  }

  return { render, refresh, init };
})();
