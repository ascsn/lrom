'use strict';

(() => {
  const data = window.LROMGlobalKDData;
  const cases = window.LROMCalibrationCases.filter(entry => data.cases[entry.id]);
  const $ = id => document.getElementById(id);
  const shifts = data.coefficients.map(() => 0);
  const runtime = new Map();
  const formatChange = number => (number > 0 ? '+' : '') + number.toFixed(2) + '%';

  for (const [index, entry] of cases.entries()) {
    $('kd-case').add(new Option(`${entry.target} · ${entry.energy} MeV`, index));
  }
  for (const [index, name] of data.names.entries()) $('kd-coefficient').add(new Option(name, index));
  $('kd-coefficient').value = '2';

  function draw() {
    const entry = cases[Number($('kd-case').value)];
    if (!runtime.has(entry.id)) {
      const model = window.LROMGlobalKD.create(entry);
      const reference = model.local(data.coefficients);
      runtime.set(entry.id, {model, reference, curve: model.curve(reference)});
    }
    const {model, reference, curve} = runtime.get(entry.id);
    const coefficients = data.coefficients.map((value, i) => value * (1 + shifts[i] / 100));
    const indices = shifts.flatMap((value, index) => value ? [index] : []);
    $('kd-edits').textContent = indices.length
      ? 'Active edits · ' + indices.map(i => data.names[i] + ' ' + formatChange(shifts[i])).join(' · ')
      : 'All coefficients are at their reference values.';

    const adjusted = model.local(coefficients);
    const changes = adjusted.map((value, i) => 100 * (value / reference[i] - 1));
    const outside = changes.flatMap((value, i) =>
      Math.abs(value) > 100 * data.localHalfWidths[i] + 1e-10 ? [i] : []);
    const candidate = outside.length ? null : model.curve(adjusted);
    $('kd-status').textContent = outside.length
      ? 'Prediction hidden because these inputs exceed the emulator training bounds for this case: ' +
        outside.map(i => window.LROMGlobalKD.localLabels[i][0].toLowerCase()).join(', ') + '.'
      : candidate ? 'All optical inputs are within the emulator’s training bounds.'
        : 'The reduced system could not be solved at these inputs.';

    const clean = values => Array.from(values || [], (value, i) =>
      [entry.plotAngles[i], value > 0 ? Math.log10(value) : NaN]);
    const lines = [
      {color: '#8dccf5', points: clean(candidate)},
      {color: '#b3bfd0', dash: '6 4', points: clean(curve)},
    ];
    const spread = lines.flatMap(line => line.points.map(point => point[1])).filter(Number.isFinite);
    const low = Math.floor(Math.min(...spread)), high = Math.ceil(Math.max(...spread));
    CompanionPlot.draw($('kd-plot'), {
      x: [0, 180], y: [low, high], xLabel: 'Center-of-mass angle [deg]', yLabel: 'Cross section [mb/sr]',
      xTicks: [0, 30, 60, 90, 120, 150, 180].map(value => [value, value]),
      yTicks: Array.from({length: high - low + 1}, (_, i) => [i + low, Number(10 ** (i + low)).toPrecision(1)]),
      series: lines,
    });
    $('kd-local-values').replaceChildren(...window.LROMGlobalKD.localLabels.map(([label, unit], i) => {
      const row = document.createElement('tr');
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = `${label} [${unit}]`;
      row.append(heading);
      for (const value of [reference[i].toPrecision(5), adjusted[i].toPrecision(5), formatChange(changes[i])]) {
        const cell = row.insertCell();
        cell.className = 'num';
        cell.textContent = value;
      }
      if (outside.includes(i)) row.style.color = '#edab7c';
      return row;
    }));
  }

  function syncShift() {
    const value = shifts[Number($('kd-coefficient').value)];
    $('kd-shift').value = value;
    $('kd-shift-value').value = formatChange(value);
    $('kd-shift').setAttribute('aria-valuetext', formatChange(value));
  }

  $('kd-coefficient').addEventListener('change', syncShift);
  $('kd-case').addEventListener('change', draw);
  $('kd-shift').addEventListener('input', () => {
    shifts[Number($('kd-coefficient').value)] = Number($('kd-shift').value);
    syncShift();
    draw();
  });
  $('kd-reset').addEventListener('click', () => {
    shifts.fill(0);
    syncShift();
    draw();
  });
  syncShift();
  draw();
})();
