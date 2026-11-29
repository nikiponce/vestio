/* Gráficos con Chart.js */
window.Graficos = (function () {
  const PALETA = ['#2563eb', '#16a34a', '#f59e0b', '#9333ea', '#e11d48', '#0891b2', '#65a30d', '#ea580c', '#64748b'];
  const charts = {};

  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

  function crear(id, config) {
    if (charts[id]) charts[id].destroy();
    charts[id] = new Chart(document.getElementById(id), config);
  }

  function render(posiciones, serie, fmt) {
    if (typeof Chart === 'undefined') return;
    const txt = css('--muted'), linea = css('--line');
    Chart.defaults.color = txt;
    Chart.defaults.borderColor = linea;
    Chart.defaults.maintainAspectRatio = false;

    const abiertas = posiciones.filter(p => p.valor != null).sort((a, b) => b.valor - a.valor);

    crear('g-reparto', {
      type: 'doughnut',
      data: {
        labels: abiertas.map(p => p.activo),
        datasets: [{ data: abiertas.map(p => p.valor), backgroundColor: abiertas.map((_, i) => PALETA[i % PALETA.length]), borderColor: css('--card'), borderWidth: 2 }],
      },
      options: {
        cutout: '62%',
        plugins: {
          legend: { position: 'bottom' },
          tooltip: { callbacks: { label: (c) => `${c.label}: ${fmt.eur(c.parsed)} (${fmt.pct(abiertas[c.dataIndex].pesoPct)})` } },
        },
      },
    });

    const conRent = abiertas.filter(p => p.rentabilidadPct != null);
    crear('g-rent', {
      type: 'bar',
      data: {
        labels: conRent.map(p => p.activo),
        datasets: [{
          data: conRent.map(p => p.rentabilidadPct * 100),
          backgroundColor: conRent.map(p => (p.rentabilidad >= 0 ? css('--pos') : css('--neg'))),
          borderRadius: 4,
        }],
      },
      options: {
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (c) => `${fmt.pct(conRent[c.dataIndex].rentabilidadPct)} · ${fmt.eur(conRent[c.dataIndex].rentabilidad)}` } },
        },
        scales: { x: { ticks: { callback: (v) => `${v}%` } } },
      },
    });

    crear('g-evol', {
      type: 'line',
      data: {
        labels: serie.map(p => p.fecha),
        datasets: [{ label: 'Capital invertido', data: serie.map(p => p.capital), borderColor: PALETA[0], backgroundColor: PALETA[0] + '22', fill: true, stepped: true, pointRadius: 3 }],
      },
      options: {
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => fmt.eur(c.parsed.y) } } },
        scales: { y: { beginAtZero: true, ticks: { callback: (v) => fmt.eur(v) } } },
      },
    });
  }

  return { render };
})();
