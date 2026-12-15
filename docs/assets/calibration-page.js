"use strict";

(() => {
  const engine = window.LROMCalibration;
  const cases = [...window.LROMCalibrationCases];
  const angles = Array.from({length: 91}, (_, i) => i * 2);
  for (const row of window.LROM_MEASUREMENTS) {
    if (row.energy < 5 || row.energy > 30 || cases.some(data => data.id === row.id)) continue;
    cases.push({...row, plotAngles: angles, fractionalSupport: [-.08, .08], normalizationFraction: .05,
      observations: row.points.map(([angle, direct, , measured, compound, stat]) => [angle, direct, measured, compound, stat]),
      makePredictor() {
        const model = window.LROMGlobalKD.forKinematics(row.mass, row.z, row.energy, this.observations, angles);
        const reference = model.local(window.LROMGlobalKDData.coefficients);
        this.centralStrengths = [reference[0], reference[6]];
        return model.fractional(reference);
      },
    });
  }
  const size = 61;
  const drawCount = 4000;
  const seed = 39714;
  const svgNS = "http://www.w3.org/2000/svg";
  const ui = Object.fromEntries([
    "controls", "case", "record", "compound", "norm", "discrepancy", "discrepancy-value",
    "tempered", "run", "reset", "status", "results", "fit-summary", "curve", "heatmap",
    "density", "density-axes", "summaries", "download", "datasets", "angles", "angle-summary",
    "use-all", "use-none", "filter", "prior", "edit-point", "edit-value", "edit-error", "edit-apply", "edit-restore", "edit-status",
  ].map(id => [id, document.getElementById("cal-" + id)]));
  const cache = new Map();
  const query = new URLSearchParams(location.search);
  const initialIndex = Math.max(0, cases.findIndex(data => data.id === query.get("record") || data.accession === query.get("case")));
  const datasets = new Set([cases[initialIndex].id]);
  const allIndices = data => data.observations.map((_, index) => index);
  const pointMasks = new Map(cases.map(data => [data.id, new Set(allIndices(data))]));
  const originals = new Map(cases.map(data => [data.id, data.observations.map(point => [...point])]));
  let anglePickerCase = null;
  let latest = null;
  let request = 0;

  function add(parent, name, attributes, content) {
    const el = document.createElementNS(svgNS, name);
    Object.entries(attributes).forEach(([key, value]) => el.setAttribute(key, value));
    if (content !== undefined) el.textContent = content;
    parent.append(el);
    return el;
  }

  function line(parent, x1, y1, x2, y2, extras = {}) {
    add(parent, "line", {x1, y1, x2, y2, ...extras});
  }

  function text(parent, x, y, value, extras = {}) {
    add(parent, "text", {x, y, "font-size": 13, ...extras}, value);
  }

  function path(parent, coords, style, closed = false) {
    const d = coords.map(([x, y], i) => (i ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2)).join(" ");
    add(parent, "path", {d: d + (closed ? " Z" : ""), ...style});
  }

  function logAxisLabel(power) {
    const superscript = {"-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵",
      6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹"};
    return "10" + Array.from(power.toString(), digit => superscript[digit]).join("");
  }

  function renderCrossSection(data, central, grid, weights) {
    const {observations, plotAngles} = data;
    const probs = [.05, .50, .95];
    const quantiles = weights ? plotAngles.map((_, point) => engine.weightedQuantiles(
      grid.map(({prediction}) => prediction[observations.length + point]), weights, probs)) : [];
    const limitInputs = [
      ...central.slice(observations.length),
      ...quantiles.flat(),
      ...observations.flatMap(([, y, , , error]) => [y - error, y + error]),
    ].filter(value => value > 0);
    const lo = Math.floor(Math.log10(Math.min(...limitInputs)));
    const hi = Math.max(lo + 1, Math.ceil(Math.log10(Math.max(...limitInputs))));
    const svg = ui.curve;
    svg.replaceChildren();
    const margin = {left: 69, right: 629, top: 14, bottom: 276};
    const x = angle => margin.left + (margin.right - margin.left) * angle / 180;
    const y = value => margin.bottom - (margin.bottom - margin.top)
      * (Math.log10(Math.max(value, 10 ** lo)) - lo) / (hi - lo);
    const gridLine = {stroke: "#31425d", "stroke-width": 1};
    const axis = {stroke: "#7388a7", "stroke-width": 1.2};
    add(svg, "rect", {x: margin.left, y: margin.top, width: margin.right - margin.left,
      height: margin.bottom - margin.top, fill: "#101829"});
    for (let angle = 0; angle <= 180; angle += 30) {
      line(svg, x(angle), margin.top, x(angle), margin.bottom, gridLine);
      text(svg, x(angle), margin.bottom + 20, angle, {"text-anchor": "middle"});
    }
    for (let power = lo; power <= hi; power++) {
      line(svg, margin.left, y(10 ** power), margin.right, y(10 ** power), gridLine);
      text(svg, margin.left - 10, y(10 ** power) + 4, logAxisLabel(power), {"text-anchor": "end"});
    }
    const curve = (index, angles, values) => angles.map((angle, i) => [x(angle), y(values[i][index])]);
    if (weights) {
      const lower = curve(0, plotAngles, quantiles);
      const upper = curve(2, plotAngles, quantiles).reverse();
      path(svg, lower.concat(upper), {fill: "#365477"}, true);
      path(svg, curve(1, plotAngles, quantiles), {fill: "none", stroke: "#9bdcff", "stroke-width": 2.4});
    }
    path(svg, plotAngles.map((angle, i) => [x(angle), y(central[observations.length + i])]),
      {fill: "none", stroke: "#efa67e", "stroke-width": 2, "stroke-dasharray": "5 4"});
    const inFit = datasets.has(data.id);
    const selected = pointMasks.get(data.id);
    observations.forEach(([angle, value, , , error], index) => {
      const included = inFit && selected.has(index);
      const color = included ? "#c6eaff" : "#8796ab";
      line(svg, x(angle), y(value - error), x(angle), y(value + error), {stroke: color, "stroke-width": 1, opacity: included ? .8 : .45});
      const marker = add(svg, "g", {"class": inFit ? "cal-interactive-point" : "", "data-angle-index": index});
      add(marker, "circle", {cx: x(angle), cy: y(value), r: 3.6,
        fill: included ? "#101829" : "#49546a", stroke: color, "stroke-width": 1.35});
      add(marker, "circle", {cx: x(angle), cy: y(value), r: 8, fill: "transparent"});
      add(marker, "title", {}, angle.toFixed(2) + "°, " + value.toPrecision(4) + " mb/sr · " +
        (included ? "included" : "excluded"));
      if (inFit) marker.addEventListener("click", () => {
        if (selected.has(index)) selected.delete(index);
        else selected.add(index);
        update();
      });
    });
    line(svg, margin.left, margin.top, margin.left, margin.bottom, axis);
    line(svg, margin.left, margin.bottom, margin.right, margin.bottom, axis);
    text(svg, (margin.left + margin.right) / 2, 323, "Center-of-mass scattering angle (°)", {"text-anchor": "middle", "font-size": 16});
    text(svg, 18, (margin.top + margin.bottom) / 2, "dσ/dΩ  (mb/sr)", {
      "text-anchor": "middle", "font-size": 16, transform: "rotate(-90 18 " + (margin.top + margin.bottom) / 2 + ")",
    });
  }

  function renderDensity(densities) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d");
    const pixels = context.createImageData(size, size);
    const peak = Math.max(...densities);
    const light = [17, 25, 43], dark = [73, 153, 211];
    for (let i = 0; i < densities.length; i++) {
      const row = Math.floor(i / size);
      const col = i % size;
      const offset = 4 * ((size - 1 - row) * size + col);
      const shade = (densities[i] / peak) ** .45;
      for (let channel = 0; channel < 3; channel++) {
        pixels.data[offset + channel] = light[channel] + shade * (dark[channel] - light[channel]);
      }
      pixels.data[offset + 3] = 255;
    }
    context.putImageData(pixels, 0, 0);
    ui.density.setAttribute("href", canvas.toDataURL());
    const axis = ui["density-axes"];
    axis.replaceChildren();
    const base = {stroke: "#405a60", "stroke-width": 1.2};
    const margin = {left: 66, right: 352, top: 20, bottom: 230};
    line(axis, margin.left, margin.top, margin.left, margin.bottom, base);
    line(axis, margin.left, margin.bottom, margin.right, margin.bottom, base);
    [-8, -4, 0, 4, 8].forEach((v, i) => {
      const x = margin.left + i * (margin.right - margin.left) / 4;
      const y = margin.bottom - i * (margin.bottom - margin.top) / 4;
      const label = (v > 0 ? "+" : "") + v + "%";
      text(axis, x, 247, label, {"text-anchor": "middle"});
      text(axis, 57, y + 4, label, {"text-anchor": "end"});
    });
    const cx = (margin.left + margin.right) / 2, cy = (margin.top + margin.bottom) / 2;
    const cross = {stroke: "#fff", "stroke-width": 1.5, "paint-order": "stroke", filter: "drop-shadow(0 0 1px #193747)"};
    line(axis, cx - 7, cy, cx + 7, cy, cross);
    line(axis, cx, cy - 7, cx, cy + 7, cross);
    text(axis, cx, 272, "Real volume strength Vᵥ", {"text-anchor": "middle", "font-size": 15});
    text(axis, 13, cy, "Surface absorption Wᴅ",
      {"text-anchor": "middle", "font-size": 15, transform: "rotate(-90 13 " + cy + ")"});
  }

  function percent(value) {
    const snapped = Math.abs(value) < .0005 ? 0 : value;
    return (snapped > 0 ? "+" : "") + (snapped * 100).toFixed(1).replace("-", "−") + "%";
  }

  function statistic(label, value) {
    const element = document.createElement("p");
    element.className = "cal-stat";
    const name = document.createElement("span");
    name.textContent = label;
    const estimate = document.createElement("strong");
    estimate.textContent = value;
    element.append(name, estimate);
    ui.summaries.append(element);
  }

  function renderStatistics(grid, weights) {
    ui.summaries.replaceChildren();
    for (const [key, name] of [["x", "Real volume strength"], ["y", "Surface absorption"]]) {
      const q = engine.weightedQuantiles(grid.map(item => item[key]), weights, [.05, .5, .95]);
      statistic(name + " · median shift", percent(q[1]));
      statistic("90% credible interval", percent(q[0]) + " to " + percent(q[2]));
    }
    const nearEdge = grid.reduce((sum, item, i) => {
      const onEdge = Math.max(Math.abs(item.x), Math.abs(item.y)) >= .08 - .08 * 2 / (size - 1);
      return sum + (onEdge ? weights[i] : 0);
    }, 0);
    if (nearEdge > .08) {
      const note = document.createElement("p");
      note.className = "cal-warning";
      note.textContent = Math.round(nearEdge * 100) + "% of the posterior mass lies within one grid step of the prior boundary.";
      ui.summaries.append(note);
    }
  }

  function settings() {
    const view = cases[Number(ui.case.value)];
    const included = cases.filter(data => datasets.has(data.id)).map(data => ({
      data, indices: allIndices(data).filter(index => pointMasks.get(data.id).has(index)),
      tau: ui.norm.value === "reported" ? data.normalizationFraction : 0,
    })).filter(({indices}) => indices.length);
    return {view, included, compound: ui.compound.value, gamma: Number(ui.discrepancy.value),
      count: included.reduce((sum, {indices}) => sum + indices.length, 0),
      temper: Number(ui.tempered.value), priorSd: Number(ui.prior.value)};
  }

  const renderNext = () => new Promise(resolve => setTimeout(resolve, 0));

  async function getGrid(data, ticket) {
    if (cache.has(data.id)) return cache.get(data.id);
    const predict = data.makePredictor?.() ?? engine.makeForward(data);
    const [min, max] = data.fractionalSupport;
    const grid = [];
    const step = (max - min) / (size - 1);
    let rejected = 0;
    for (let iy = 0; iy < size; iy++) {
      for (let ix = 0; ix < size; ix++) {
        const x = min + ix * step, y = min + iy * step;
        const boundaryWeight = (ix === 0 || ix === size - 1 ? .5 : 1) * (iy === 0 || iy === size - 1 ? .5 : 1);
        const prediction = predict(x, y);
        if (!prediction || !prediction.every(value => Number.isFinite(value) && value > 0)) rejected++;
        grid.push({x, y, prediction, weight: boundaryWeight});
      }
      if (iy % 8 === 0) {
        ui.status.textContent = "Solving the LROM grid · " + Math.round((iy + 1) * 100 / size) + "%";
        await renderNext();
        if (ticket !== request) return null;
      }
    }
    if (rejected) throw new Error("The forward model returned invalid cross sections at " + rejected + " grid points.");
    const result = {grid, central: predict(0, 0)};
    cache.set(data.id, result);
    return result;
  }

  function setRecord(data) {
    const anchor = document.createElement("a");
    anchor.href = "https://nds.iaea.org/dataexplorer/api/exfor/subentry/" + encodeURIComponent(data.accession.slice(0, -3))
      + "/" + encodeURIComponent(data.accession.slice(-3));
    anchor.target = "_blank";
    anchor.rel = "noopener";
    anchor.textContent = "EXFOR " + data.accession;
    ui.record.replaceChildren(anchor, " · " + data.observations.length + " measured angles");
  }

  function syncPointPicker(data) {
    const selected = pointMasks.get(data.id);
    if (anglePickerCase !== data.id) {
      ui.angles.replaceChildren(...data.observations.map(([angle, value], index) => {
        const label = document.createElement("label");
        const box = document.createElement("input");
        box.type = "checkbox";
        box.value = index;
        label.append(box, angle.toFixed(2) + "°");
        label.title = value.toPrecision(4) + " mb/sr";
        return label;
      }));
      anglePickerCase = data.id;
      ui["edit-point"].replaceChildren(...data.observations.map(([angle], i) => new Option(angle.toFixed(2) + "°", i)));
      syncEdit();
    }
    for (const box of ui.angles.querySelectorAll("input")) box.checked = selected.has(Number(box.value));
    ui["angle-summary"].textContent = "Choose angles · " + selected.size + "/" + data.observations.length + " selected";
    for (const box of ui.datasets.querySelectorAll("input")) {
      box.checked = datasets.has(box.value);
      const count = pointMasks.get(box.value).size;
      box.parentElement.querySelector("small").textContent = box.checked ? count + " points" : "";
    }
  }

  function syncEdit() {
    const data = cases[Number(ui.case.value)];
    const row = data.observations[Number(ui["edit-point"].value)];
    ui["edit-value"].value = row[1];
    ui["edit-error"].value = row[4];
    ui["edit-status"].textContent = "";
  }

  function describeFit({view, included, count}, completed = false) {
    const curve = view.target + " at " + view.energy + " MeV";
    const current = included.find(({data}) => data.id === view.id);
    return curve + (current ? " · " + current.indices.length + "/" + view.observations.length + " angles used"
      : completed ? " · posterior prediction for a curve outside the fit" : " · no angles from this curve in the fit") +
      (count ? " · Fit: " + included.length + (included.length === 1 ? " distribution" : " distributions") +
        ", " + count + " total points" : "");
  }

  async function update() {
    const ticket = ++request;
    const config = settings();
    const {view, included, count, gamma, compound, temper, priorSd} = config;
    setRecord(view);
    syncPointPicker(view);
    ui["discrepancy-value"].textContent = gamma.toFixed(2);
    ui["fit-summary"].textContent = describeFit(config);
    const reference = cache.get(view.id)?.central ?? view.validation?.[0].curve ?? view.makePredictor()(0, 0);
    renderCrossSection(view, reference);
    ui.download.disabled = true;
    latest = null;
    ui.density.removeAttribute("href");
    window.LROMChain.clear();
    ui["density-axes"].replaceChildren();
    ui.summaries.replaceChildren();
    ui.results.setAttribute("aria-busy", count ? "true" : "false");
    if (!count) {
      ui.run.disabled = true;
      ui.status.textContent = "Include at least one angle from a selected distribution to run the calibration.";
      return;
    }
    ui.run.disabled = true;
    ui.status.textContent = "Evaluating the posterior…";
    try {
      await renderNext();
      if (ticket !== request) return;
      const fitted = [];
      for (const {data, indices, tau} of included) {
        const evaluation = await getGrid(data, ticket);
        if (!evaluation || ticket !== request) return;
        const likelihood = engine.makeLikelihood(data.observations, gamma, compound, tau, false, indices);
        fitted.push({id: data.id, evaluation, likelihood});
      }
      const evaluation = fitted.find(({id}) => id === view.id)?.evaluation ?? await getGrid(view, ticket);
      if (!evaluation || ticket !== request) return;
      const {grid, central} = evaluation;
      const divisor = count ** temper;
      const jointLikelihood = (_, index) => fitted.reduce((sum, entry) =>
        sum + entry.likelihood(entry.evaluation.grid[index].prediction), 0) / divisor;
      const weights = engine.posterior(grid, jointLikelihood, priorSd);
      const density = weights.map((weight, i) => weight / grid[i].weight);
      renderCrossSection(view, central, grid, weights);
      renderDensity(density);
      window.LROMChain.setTarget(grid, density, size);
      renderStatistics(grid, weights);
      latest = {grid, weights, config};
      ui["fit-summary"].textContent = describeFit(config, true);
      ui.status.textContent = grid.length.toLocaleString() + " grid points · " + drawCount.toLocaleString() + " draws ready";
      ui.download.disabled = false;
    } catch (error) {
      ui.status.textContent = error.message;
      console.error(error);
    } finally {
      if (ticket === request) {
        ui.run.disabled = false;
        ui.results.setAttribute("aria-busy", "false");
      }
    }
  }

  function download() {
    if (!latest) return;
    const {grid, weights, config} = latest;
    const {included, count, gamma, compound, temper} = config;
    const single = included.length === 1 ? included[0] : null;
    const quote = value => '"' + value.replaceAll('"', '""') + '"';
    const records = quote(JSON.stringify(included.map(({data, indices, tau}) => ({
      record_id: data.id, accession: data.accession, energy_MeV: data.energy,
      Vv_reference_MeV: data.centralStrengths[0], Wd_reference_MeV: data.centralStrengths[1],
      log_normalization_width: tau, observation_indices_zero_based: indices,
      observations: indices.map(index => data.observations[index]), prior_sd: config.priorSd,
    }))));
    const csv = ["draw,exfor_accession,energy_MeV,Vv_MeV,Wd_MeV,Vv_fractional_shift,Wd_fractional_shift,log_discrepancy,compound_uncertainty,log_normalization_width,likelihood_divisor,selected_point_count,selection_json"];
    const outcome = engine.resample(weights, drawCount, seed);
    for (const [i, index] of outcome.entries()) {
      const {x, y} = grid[index];
      csv.push([i + 1, single?.data.accession ?? "", single?.data.energy ?? "",
        single ? single.data.centralStrengths[0] * (1 + x) : "",
        single ? single.data.centralStrengths[1] * (1 + y) : "",
        x, y, gamma, compound, single?.tau ?? "", count ** temper, count, records].join(","));
    }
    const url = URL.createObjectURL(new Blob([csv.join("\n") + "\n"], {type: "text/csv"}));
    const link = document.createElement("a");
    link.href = url;
    link.download = single
      ? "lrom-calibration-" + single.data.target + "-" + single.data.energy + "-MeV.csv"
      : "lrom-calibration-joint.csv";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  cases.forEach((data, index) => {
    const option = document.createElement("option");
    option.value = index;
    option.textContent = data.target + "(n,n) · " + data.energy + " MeV · " + data.accession;
    ui.case.append(option);
    const label = document.createElement("label");
    const box = document.createElement("input");
    const count = document.createElement("small");
    box.type = "checkbox";
    box.value = data.id;
    label.className = "cal-checkbox";
    label.append(box, option.textContent, count);
    ui.datasets.append(label);
  });
  ui.case.value = initialIndex;

  function filterDatasets() {
    const term = ui.filter.value.trim().toLowerCase();
    for (const box of ui.datasets.querySelectorAll("input")) {
      box.parentElement.hidden = !datasets.has(box.value) && Boolean(term) && !box.parentElement.textContent.toLowerCase().includes(term);
    }
  }
  ui.filter.addEventListener("input", filterDatasets);
  ui["edit-point"].addEventListener("change", syncEdit);
  ui["edit-apply"].addEventListener("click", () => {
    const data = settings().view, row = data.observations[Number(ui["edit-point"].value)];
    const value = Number(ui["edit-value"].value), error = Number(ui["edit-error"].value);
    if (!(value > 0 && error > 0)) { ui["edit-status"].textContent = "Enter a positive value and error."; return; }
    row[1] = value; row[2] = value + row[3]; row[4] = error;
    ui["edit-status"].textContent = "Using the edited observation.";
    update();
  });
  ui["edit-restore"].addEventListener("click", () => {
    const data = settings().view, i = Number(ui["edit-point"].value);
    data.observations[i] = [...originals.get(data.id)[i]];
    syncEdit();
    update();
  });

  ui.controls.addEventListener("submit", event => {
    event.preventDefault();
    update();
  });
  ui.controls.addEventListener("change", event => {
    const target = event.target;
    if (target === ui.filter || target.closest("#cal-edit")) return;
    if (ui.datasets.contains(target)) {
      if (target.checked) datasets.add(target.value);
      else datasets.delete(target.value);
    } else if (ui.angles.contains(target)) {
      const points = pointMasks.get(settings().view.id);
      if (target.checked) points.add(Number(target.value));
      else points.delete(Number(target.value));
    }
    update();
  });
  ui["use-all"].addEventListener("click", () => {
    const data = settings().view;
    pointMasks.set(data.id, new Set(allIndices(data)));
    update();
  });
  ui["use-none"].addEventListener("click", () => {
    pointMasks.get(settings().view.id).clear();
    update();
  });
  ui.discrepancy.addEventListener("input", () => {
    ui["discrepancy-value"].textContent = Number(ui.discrepancy.value).toFixed(2);
    ui.download.disabled = true;
  });
  ui.reset.addEventListener("click", () => {
    ui.controls.reset();
    datasets.clear();
    datasets.add(cases[initialIndex].id);
    ui.case.value = initialIndex;
    for (const data of cases) {
      pointMasks.set(data.id, new Set(allIndices(data)));
      data.observations = originals.get(data.id).map(point => [...point]);
    }
    anglePickerCase = null;
    filterDatasets();
    update();
  });
  ui.download.addEventListener("click", download);
  update();
})();
