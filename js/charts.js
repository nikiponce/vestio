/* Charts with Chart.js */
window.Charts = (function () {
  const PALETTE = ['#2563eb', '#16a34a', '#f59e0b', '#9333ea', '#e11d48', '#0891b2', '#65a30d', '#ea580c', '#64748b'];
  const charts = {};
  let last = null;

  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

  function create(id, config) {
    if (charts[id]) charts[id].destroy();
    charts[id] = new Chart(document.getElementById(id), config);
  }

  function render(positions, series, fmt) {
    last = [positions, series, fmt];
    if (typeof Chart === 'undefined') return;
    Chart.defaults.color = css('--muted');
    Chart.defaults.borderColor = css('--line');
    Chart.defaults.maintainAspectRatio = false;

    const open = positions.filter(p => p.value != null).sort((a, b) => b.value - a.value);

    create('g-allocation', {
      type: 'doughnut',
      data: {
        labels: open.map(p => p.asset),
        datasets: [{ data: open.map(p => p.value), backgroundColor: open.map((_, i) => PALETTE[i % PALETTE.length]), borderColor: css('--card'), borderWidth: 2 }],
      },
      options: {
        cutout: '62%',
        plugins: {
          legend: { position: 'bottom' },
          tooltip: { callbacks: { label: (c) => `${c.label}: ${fmt.money(c.parsed)} (${fmt.pct(open[c.dataIndex].weightPct)})` } },
        },
      },
    });

    const withGain = open.filter(p => p.gainPct != null);
    create('g-gain', {
      type: 'bar',
      data: {
        labels: withGain.map(p => p.asset),
        datasets: [{
          data: withGain.map(p => p.gainPct * 100),
          backgroundColor: withGain.map(p => (p.gain >= 0 ? css('--pos') : css('--neg'))),
          borderRadius: 4,
        }],
      },
      options: {
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (c) => `${fmt.pct(withGain[c.dataIndex].gainPct)} · ${fmt.money(withGain[c.dataIndex].gain)}` } },
        },
        scales: { x: { ticks: { callback: (v) => `${v}%` } } },
      },
    });

    create('g-capital', {
      type: 'line',
      data: {
        labels: series.map(p => p.date),
        datasets: [{ label: 'Capital invertido', data: series.map(p => p.capital), borderColor: PALETTE[0], backgroundColor: PALETTE[0] + '22', fill: true, stepped: true, pointRadius: 3 }],
      },
      options: {
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => fmt.money(c.parsed.y) } } },
        scales: { y: { beginAtZero: true, ticks: { callback: (v) => fmt.money(v) } } },
      },
    });
  }

  /** Redraws with the current theme's colors. */
  function refresh() { if (last) render(...last); }

  return { render, refresh };
})();
