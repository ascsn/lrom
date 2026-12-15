(() => {
  "use strict";

  const $ = (id) => document.getElementById(`data-${id}`);
  const measurements = window.LROM_MEASUREMENTS;
  const prediction = window.LROM_PREDICTIONS;
  const corpus = window.LROM_CORPUS_PREDICTIONS;
  const byId = new Map(measurements.map((record) => [record.id, record]));
  const featured = [
    "kyle:10414002:Cu-63:5.5:0",
    "kyle:12930004:Ni-60:13.941:8",
    "kyle:12997002:Fe-54:16.929:6",
    "kyle:10867004:Mo-98:26:15",
    "kyle:12701005:Pb-208:40:15",
  ].map(id => byId.get(id));
  const panelFor = new Map(featured.map((record, i) => [record.id, i + 1]));
  const colors = ["#8dccf5", "#baa5ef", "#90d4af", "#f1cf83", "#eda5c9"];
  const selected = new Map();
  const offsets = new Map();
  let replacing = null;
  let mapView = "energy";
  const svg = $("chart");
  const svgNS = "http://www.w3.org/2000/svg";

  function element(name, content, className) {
    const node = document.createElement(name);
    if (content) node.textContent = content;
    if (className) node.className = className;
    return node;
  }

  function draw(parent, name, attributes = {}, content = "") {
    const node = document.createElementNS(svgNS, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (content) node.textContent = content;
    parent.append(node);
    return node;
  }

  function label(record) {
    return `${record.target} · ${record.energy} MeV`;
  }

  function mapRecords() {
    const chart = $("map");
    const minEnergy = Math.min(3, ...measurements.map(record => record.energy));
    const maxEnergy = Math.max(150, ...measurements.map(record => record.energy));
    const x = a => 65 + (a - 20) * 3.03;
    const y = e => 296 - Math.log(e / minEnergy) * 244 / Math.log(maxEnergy / minEnergy);
    const group = new Map();
    for (const record of measurements) {
      const key = `${record.mass},${record.energy}`;
      if (!group.has(key)) group.set(key, []);
      group.get(key).push(record);
    }
    for (const e of [3, 5, 10, 20, 50, 100, 150]) {
      draw(chart, "line", {x1: 65, y1: y(e), x2: 650, y2: y(e), class: "data-gridline"});
      draw(chart, "text", {x: 54, y: y(e) + 4, "text-anchor": "end"}, String(e));
    }
    for (const a of [20, 50, 80, 110, 140, 170, 200]) {
      draw(chart, "line", {x1: x(a), y1: 54, x2: x(a), y2: 303, class: "data-gridline"});
      draw(chart, "text", {x: x(a), y: 322, "text-anchor": "middle"}, String(a));
    }
    draw(chart, "text", {x: 350, y: 345, "text-anchor": "middle"}, "Mass number A");
    draw(chart, "text", {x: 15, y: 180, transform: "rotate(-90 15 180)", "text-anchor": "middle"}, "Beam energy [MeV]");
    const points = [...group.values()].map(records => {
      const [{mass, energy}] = records;
      const shared = new Set(records.map(record => record.target)).size > 1;
      const name = shared ? `A = ${mass} · ${energy} MeV` : label(records[0]);
      return {
        x: x(mass), y: y(energy), name,
        show: () => $("map-matches").replaceChildren(
          element("strong", name), ...records.map(record => recordButton(record, shared))),
      };
    });
    drawMapPoints(chart, points, 4);
  }

  function recordButton(record, showTarget = false) {
    const action = replacing ? "Use" : "Add";
    const target = showTarget ? `${record.target} · ` : "";
    const button = element("button", `${action} ${target}EXFOR ${record.accession} · ${record.role}`, "button secondary");
    button.type = "button";
    button.disabled = selected.has(record.id) || (!replacing && selected.size === colors.length);
    button.addEventListener("click", () => {
      if (replacing) replaceCurve(replacing, record.id);
      else select(record.id);
      $("map-dialog").close();
    });
    return button;
  }

  function drawMapPoints(chart, points, radius) {
    const inspect = point => {
      chart.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", false);
      point.marker.setAttribute("aria-pressed", true);
      point.show();
    };
    for (const point of points) {
      const {x, y, name} = point;
      const marker = draw(chart, "g", {role: "button", tabindex: 0, "aria-label": name, "aria-pressed": false});
      point.marker = marker;
      draw(marker, "circle", {cx: x, cy: y, r: radius, class: "data-map-point"});
      draw(marker, "title", {}, name);
      marker.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          inspect(point);
        }
      });
    }
    chart.addEventListener("click", event => {
      const transform = chart.getScreenCTM();
      if (!transform) return;
      const position = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse());
      let nearest, distance = 12;
      for (const point of points) {
        const candidate = Math.hypot(point.x - position.x, point.y - position.y);
        if (candidate < distance) {
          nearest = point;
          distance = candidate;
        }
      }
      if (nearest) inspect(nearest);
    });
  }

  function mapNuclides() {
    const chart = $("nuclear-map");
    const {x, y} = LROMKinematics.drawNuclideBackdrop(chart);
    const isotopes = new Map();
    for (const record of measurements) {
      if (!isotopes.has(record.target)) isotopes.set(record.target, []);
      isotopes.get(record.target).push(record);
    }
    const points = [...isotopes.entries()].map(([name, records]) => {
      const [{mass, z}] = records;
      return {x: x(mass-z), y: y(z), name, show: () => showIsotopeEnergies(name, records)};
    });
    drawMapPoints(chart, points, 2.7);
  }

  function showIsotopeEnergies(name, records) {
    const energies = new Map();
    for (const record of records) {
      if (!energies.has(record.energy)) energies.set(record.energy, []);
      energies.get(record.energy).push(record);
    }
    const rows = [...energies].sort(([a], [b]) => a-b).map(([energy, matches]) => {
      const row = element("div", "", "data-map-energy");
      row.append(element("strong", `${energy} MeV`), ...matches.map(record => recordButton(record)));
      return row;
    });
    $("map-matches").replaceChildren(element("h3", name), ...rows);
  }

  function dot(color) {
    const result = element("span", "", "data-dot");
    result.style.setProperty("--curve-color", color);
    result.setAttribute("aria-hidden", "true");
    return result;
  }

  function refreshPicker() {
    const target = $("isotope").value;
    const role = $("split").value;
    const term = $("search").value.trim().toLowerCase();
    const previous = $("record").value;
    const matching = measurements.filter((record) =>
      (!target || target === record.target) && (!role || role === record.role) &&
      (!term || `${record.target} ${record.energy} ${record.accession}`.toLowerCase().includes(term)));
    $("record").replaceChildren();
    for (const record of matching) {
      const option = new Option(`${label(record)} · ${record.accession}`, record.id);
      option.disabled = selected.has(record.id);
      $("record").add(option);
    }
    if (matching.some((record) => record.id === previous) && !selected.has(previous)) {
      $("record").value = previous;
    } else {
      $("record").value = matching.find((record) => !selected.has(record.id))?.id ?? "";
    }
    $("result-count").textContent = `(${matching.length})`;
    $("record").disabled = !matching.length;
    updateAdd();
  }

  function updateAdd() {
    $("add").disabled = !$("record").value || selected.size === colors.length;
  }

  function select(id) {
    if (!byId.has(id)) return;
    if (selected.size === colors.length || selected.has(id)) return;
    const slot = colors.findIndex((color) => ![...selected.values()].includes(color));
    selected.set(id, colors[slot]);
    offsets.set(id, 2 * (colors.length - 1 - slot));
    refreshPicker();
    render();
  }

  function replaceCurve(oldId, newId) {
    if (!selected.has(oldId) || selected.has(newId) || !byId.has(newId)) return;
    const entries = [...selected];
    selected.clear();
    for (const [id, color] of entries) selected.set(id === oldId ? newId : id, color);
    offsets.set(newId, offsets.get(oldId));
    offsets.delete(oldId);
    refreshPicker();
    render();
  }

  function showMap(view) {
    mapView = view;
    const nuclear = view === "nuclear";
    const chart = $(nuclear ? "nuclear-map" : "map");
    $("energy-view").setAttribute("aria-pressed", !nuclear);
    $("nuclear-view").setAttribute("aria-pressed", nuclear);
    $("map").toggleAttribute("hidden", nuclear);
    $("nuclear-map").toggleAttribute("hidden", !nuclear);
    const help = nuclear ? "Select a measured isotope to see its available energies."
      : "Choose a point to list its measurement records. Beam energy uses a logarithmic scale.";
    $("map-help").textContent = replacing ? `Replacing ${label(byId.get(replacing))}. ${help}` : help;
    $("map-matches").replaceChildren();
    chart.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", false);
    if (!chart.children.length) {
      if (nuclear) mapNuclides();
      else mapRecords();
    }
  }

  function openMap(id = null) {
    replacing = id;
    showMap(mapView);
    $("map-dialog").showModal();
  }

  function series() {
    const direct = $("quantity").value === "direct";
    const overlay = $("overlay").value;
    return [...selected].map(([id, color]) => {
      const record = byId.get(id);
      const model = direct ? corpus.records[id] : undefined;
      const reference = model?.kd ?? prediction.records[id]?.kd;
      const baseline = reference?.length === corpus.angles.length ? reference
        : reference?.filter((_, index) => index % 3 === 0);
      const individual = direct && $("draws").checked ? corpus.individual[id] : undefined;
      let bands;
      if (model && overlay === "predictive") {
        bands = [model.lo95, model.lo68, model.median, model.hi68, model.hi95];
      }
      if (model && overlay === "optical") {
        bands = [model.opticalLo95, model.opticalLo68, model.opticalMedian, model.opticalHi68, model.opticalHi95];
      }
      return {
        record, color, bands, factor: $("layout").value === "offset" ? 10 ** offsets.get(id) : 1,
        angles: corpus.angles,
        individual: $("draw-index").value === "all" ? individual
          : individual?.filter((_, index) => index === Number($("draw-index").value)),
        baseline: direct && $("kd").checked ? baseline : undefined,
        points: record.points.map(([angle, observed, uncertainty, measured, , rawError]) =>
          [angle, direct ? observed : measured, direct ? uncertainty : rawError]),
      };
    });
  }

  function renderPlot(data) {
    const log = $("scale").value === "log";
    const errors = $("errors").checked;
    const direct = $("quantity").value === "direct";
    const outer = {left: 84, right: 740, top: 18, bottom: 405};
    const {left, right, top, bottom} = outer;
    const x = (angle) => left + (right - left) * (angle / 180);
    const values = data.flatMap(({points, bands, baseline, individual, factor}) => [
      ...points.flatMap(([, value, error]) => errors ? [value - error, value, value + error] : [value]),
      ...(bands ? [...bands[0], ...bands[4]] : []), ...(baseline ?? []), ...(individual?.flat() ?? []),
    ].map(value => value * factor)).filter((value) => Number.isFinite(value) && (!log || value > 0));

    const max = Math.max(...values, 1e-6);
    const min = Math.min(...values, max);
    const minPower = Math.floor(Math.log10(min));
    const maxPower = Math.max(minPower + 1, Math.ceil(Math.log10(max)));
    const size = Math.max(1, 10 ** Math.floor(Math.log10(max / 4)));
    const ratio = max / 4 / size;
    const linearStep = size * (ratio > 5 ? 10 : ratio > 2 ? 5 : ratio > 1 ? 2 : 1);
    const linearTop = Math.ceil(max / linearStep) * linearStep;
    const y = log
      ? (value) => bottom - (bottom - top) * (Math.log10(Math.max(value, 10 ** minPower)) - minPower) / (maxPower - minPower)
      : (value) => bottom - (bottom - top) * (Math.max(0, value) / linearTop);
    const format = new Intl.NumberFormat("en-US", {maximumSignificantDigits: 4});

    svg.replaceChildren();
    draw(svg, "title", {id: "data-svg-title"}, "Neutron elastic-scattering angular distributions");
    draw(svg, "desc", {id: "data-svg-desc"}, data.length
      ? `Center-of-mass differential cross sections for ${data.map(({record}) => label(record)).join(", ")}.`
      : "No curves selected.");
    const defs = draw(svg, "defs");
    const clip = draw(defs, "clipPath", {id: "data-chart-clip"});
    draw(clip, "rect", {x: left - 4, y: top - 3, width: right - left + 8, height: bottom - top + 4});

    for (let angle = 0; angle <= 180; angle += 30) {
      draw(svg, "line", {x1: x(angle), x2: x(angle), y1: top, y2: bottom, class: "data-gridline"});
      draw(svg, "text", {x: x(angle), y: bottom + 22, "text-anchor": "middle", class: "data-axis-text"}, `${angle}°`);
    }
    const exponentStep = Math.max(1, Math.ceil((maxPower - minPower) / 7));
    const yTicks = log
      ? Array.from({length: Math.floor((maxPower - minPower) / exponentStep) + 1}, (_, i) => 10 ** (minPower + i * exponentStep))
      : Array.from({length: Math.round(linearTop / linearStep) + 1}, (_, i) => linearStep * i);
    for (const value of yTicks) {
      draw(svg, "line", {x1: left, x2: right, y1: y(value), y2: y(value), class: "data-gridline"});
      draw(svg, "text", {x: left - 10, y: y(value) + 4, "text-anchor": "end", class: "data-axis-text"},
        log ? "10" + String(Math.round(Math.log10(value))).replace(/[\d-]/g, digit => "⁻⁰¹²³⁴⁵⁶⁷⁸⁹"["-0123456789".indexOf(digit)])
          : format.format(value));
    }
    draw(svg, "line", {x1: left, x2: left, y1: top, y2: bottom, class: "data-axis"});
    draw(svg, "line", {x1: left, x2: right, y1: bottom, y2: bottom, class: "data-axis"});
    draw(svg, "text", {x: (right + left) / 2, y: 458, "text-anchor": "middle", class: "data-axis-label"}, "Center-of-mass angle");
    draw(svg, "text", {transform: `translate(19 ${(bottom + top) / 2}) rotate(-90)`, "text-anchor": "middle", class: "data-axis-label"},
      $("layout").value === "offset" ? "Scaled dσ/dΩ [mb/sr]" : "dσ/dΩ [mb/sr]");

    const clipped = draw(svg, "g", {"clip-path": "url(#data-chart-clip)"});
    const coord = (angle, value) => `${x(angle).toFixed(2)},${y(value).toFixed(2)}`;
    for (const {bands, baseline, color, factor, angles, individual} of data) {
      if (bands) {
        const fill = (lo, hi, opacity) => {
          const lower = angles.map((angle, i) => coord(angle, lo[i] * factor));
          const upper = angles.map((angle, i) => coord(angle, hi[i] * factor)).reverse();
          draw(clipped, "polygon", {points: [...lower, ...upper].join(" "), fill: color, opacity});
        };
        fill(bands[0], bands[4], .11);
        fill(bands[1], bands[3], .19);
        draw(clipped, "polyline", {points: angles.map((angle, i) => coord(angle, bands[2][i] * factor)).join(" "),
          fill: "none", stroke: color, "stroke-width": 2.2});
      }
      for (const curve of individual ?? []) {
        draw(clipped, "polyline", {points: corpus.angles.map((angle, i) => coord(angle, curve[i] * factor)).join(" "),
          fill: "none", stroke: color, "stroke-width": 1, "stroke-opacity": .54});
      }
      if (baseline) {
        draw(clipped, "polyline", {points: angles.map((angle, i) => coord(angle, baseline[i] * factor)).join(" "),
          fill: "none", stroke: color, "stroke-width": 1.3, "stroke-dasharray": "5 4"});
      }
    }

    const pointStyle = direct ? "Compound-subtracted" : "Measured";
    for (const {points, record, color, factor} of data) {
      const group = draw(clipped, "g", {"data-record-id": record.id});
      for (const [angle, value, error] of points) {
        if (log && value <= 0) continue;
        if (errors) {
          draw(group, "line", {x1: x(angle), x2: x(angle), y1: y((value - error) * factor), y2: y((value + error) * factor), stroke: color, "stroke-opacity": .65});
        }
        const circle = draw(group, "circle", {cx: x(angle), cy: y(value * factor), r: 3.5, fill: "var(--surface, #ffffff)", stroke: color, "stroke-width": 1.55});
        draw(circle, "title", {}, `${label(record)} · ${angle}° · ${pointStyle}: ${format.format(value)} ± ${format.format(error)} mb/sr`);
      }
    }
    if (!data.length) {
      draw(svg, "text", {x: (right + left) / 2, y: (bottom + top) / 2, "text-anchor": "middle", class: "data-axis-label"}, "Add a curve to begin");
    }
  }

  function renderDetails(data) {
    const list = $("record-details");
    list.replaceChildren();
    for (const {record, color} of data) {
      const card = element("article", "", "data-record-card");
      const title = element("h3");
      title.append(dot(color), document.createTextNode(label(record)));
      card.append(title, element("p", `${record.points.length} angles · ${record.role === "training" ? "Training" : "Held-out"}${panelFor.has(record.id) ? ` · Figure 4, curve ${panelFor.get(record.id)}` : ""}`));
      const origin = element("p");
      const source = element("a", `EXFOR ${record.accession}`);
      source.href = `https://nds.iaea.org/dataexplorer/api/exfor/subentry/${encodeURIComponent(record.entry)}/${encodeURIComponent(record.accession.slice(-3))}`;
      source.target = "_blank";
      source.rel = "noopener";
      const curated = record.source ? ` · ${record.source}${record.sourceRow === null ? "" : `, row ${record.sourceRow} (zero-based)`}` : "";
      origin.append(source, document.createTextNode(curated));
      card.append(origin);
      if (record.energy >= 5 && record.energy <= 30) {
        const calibration = element("a", "Use this record in the Bayesian lab", "download-link");
        calibration.href = `calibration.html?record=${encodeURIComponent(record.id)}`;
        card.append(calibration);
      }
      if (corpus.records[record.id]) {
        const download = element("a", `Download ${corpus.draws} cross-section draws · CSV.GZ`, "download-link");
        download.href = window.LROM_SITE_CONFIG.releaseAsset(`${record.id.replaceAll(":", "_")}.csv.gz`);
        download.rel = "noopener";
        card.append(download);
      }
      list.append(card);
    }
    $("download-measurements").disabled = !data.length;
  }

  function render() {
    const direct = $("quantity").value === "direct";
    $("overlay").disabled = !direct;
    $("kd").disabled = !direct;
    $("draws").disabled = !direct;
    $("draw-options").hidden = !direct || !$("draws").checked;
    $("selected").replaceChildren();
    const data = series();
    for (const {record, color, factor} of data) {
      const id = record.id;
      const item = element("li");
      const remove = element("button", "×", "data-remove");
      remove.type = "button";
      remove.setAttribute("aria-label", `Remove ${label(record)} (${record.accession})`);
      remove.addEventListener("click", () => {
        selected.delete(id);
        offsets.delete(id);
        refreshPicker();
        render();
      });
      const actions = element("div", "", "data-slot-actions");
      const change = element("button", "Change curve", "data-text-button");
      change.type = "button";
      change.setAttribute("aria-label", `Change ${label(record)}`);
      change.addEventListener("click", () => openMap(id));
      actions.append(change, remove);
      const caption = element("span", "", "data-slot-caption");
      caption.append(dot(color), element("span", label(record)), element("small", record.role === "training" ? "Training" : "Held-out"));
      item.append(caption, actions);
      if ($("layout").value === "offset") {
        const field = element("label", "Offset ×10^", "data-slot-offset");
        const input = element("input");
        input.type = "number";
        input.min = "-12";
        input.max = "12";
        input.step = "1";
        input.value = offsets.get(id);
        input.setAttribute("aria-label", `Base-ten offset exponent for ${label(record)}`);
        input.addEventListener("change", () => {
          if (input.value !== "" && input.checkValidity()) offsets.set(id, input.valueAsNumber);
          render();
        });
        field.append(input);
        item.append(field);
      }
      $("selected").append(item);
    }
    $("status").textContent = `${selected.size} of ${colors.length} curves selected.`;
    $("clear").disabled = !selected.size;
    renderPlot(data);
    renderDetails(data);

    const withBands = data.filter(({bands}) => bands).length;
    $("plot-subtitle").textContent = data.length
      ? `${data.length} ${data.length === 1 ? "distribution" : "distributions"} · ${data.reduce((n, {points}) => n + points.length, 0)} measured angles`
      : "Filter the corpus or open a Figure 4 case.";
    $("legend").replaceChildren();
    const legendItems = data.length ? [[direct ? "Compound-subtracted data" : "Measured data", "points"]] : [];
    if (withBands) legendItems.push(["Posterior median", "median"], ["68% and 95% pointwise intervals", "interval"]);
    if (data.some(({individual}) => individual?.length)) legendItems.push([
      $("draw-index").value === "all" ? "Five archived optical draws" : "Selected archived optical draw", "median"]);
    if (data.some(({baseline}) => baseline)) legendItems.push(["Canonical KD", "reference"]);
    for (const [name, type] of legendItems) {
      const li = element("li");
      li.append(element("span", "", `data-symbol ${type}`), document.createTextNode(name));
      $("legend").append(li);
    }
    if (!direct) {
      $("plot-note").textContent = "The model predicts direct elastic scattering. Switch to compound-subtracted measurements to show a model overlay.";
    } else if (data.length && $("overlay").value !== "none" && withBands < data.length) {
      $("plot-note").textContent = "Some selected records have no archived overlay.";
    } else {
      $("plot-note").textContent = withBands ? "Bands use 512 draws from the manuscript calibration. Individual lines show optical variation." : "";
    }
  }

  function downloadMeasurements() {
    const quote = (x) => `"${String(x ?? "").replaceAll('"', '""')}"`;
    const rows = [["record_id", "target", "energy_MeV", "role", "exfor_entry", "exfor_accession", "source_file",
      "source_row_zero_based", "angle_cm_deg", "direct_mb_sr", "direct_point_error_mb_sr", "measured_mb_sr",
      "compound_elastic_mb_sr", "pre_compound_point_error_mb_sr", "point_index"]];
    for (const id of selected.keys()) {
      const r = byId.get(id);
      for (const point of r.points) rows.push([r.id, r.target, r.energy, r.role, r.entry, r.accession, r.source, r.sourceRow, ...point]);
    }
    const url = URL.createObjectURL(new Blob([rows.map((row) => row.map(quote).join(",")).join("\r\n")], {type: "text/csv"}));
    const link = element("a");
    link.href = url;
    link.download = "lrom-selected-elastic-measurements.csv";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  for (const target of new Set(measurements.map((record) => record.target))) $("isotope").add(new Option(target, target));
  for (const record of featured) {
    const item = element("li");
    const button = element("button", label(record));
    button.type = "button";
    button.append(element("span", record.role === "training" ? "Train" : "Test"));
    button.addEventListener("click", () => select(record.id));
    item.append(button);
    $("featured").append(item);
  }
  $("all-featured").addEventListener("click", () => {
    selected.clear();
    offsets.clear();
    featured.forEach((record, index) => {
      selected.set(record.id, colors[index]);
      offsets.set(record.id, 2 * (featured.length - 1 - index));
    });
    $("quantity").value = "direct";
    $("overlay").value = "predictive";
    $("scale").value = "log";
    $("layout").value = "offset";
    refreshPicker();
    render();
  });
  $("search").addEventListener("input", refreshPicker);
  for (const id of ["isotope", "split"]) $(id).addEventListener("change", refreshPicker);
  $("record").addEventListener("change", updateAdd);
  $("add").addEventListener("click", () => select($("record").value));
  $("clear").addEventListener("click", () => {
    selected.clear();
    offsets.clear();
    refreshPicker();
    render();
  });
  $("layout").addEventListener("change", () => {
    if ($("layout").value === "offset") $("scale").value = "log";
    render();
  });
  for (const id of ["quantity", "scale", "overlay", "errors", "draws", "draw-index", "kd"]) $(id).addEventListener("change", render);
  $("download-measurements").addEventListener("click", downloadMeasurements);
  $("open-map").addEventListener("click", () => openMap());
  $("energy-view").addEventListener("click", () => showMap("energy"));
  $("nuclear-view").addEventListener("click", () => showMap("nuclear"));
  const query = new URLSearchParams(location.search);
  if (byId.has(query.get("record"))) select(query.get("record"));
  else $("all-featured").click();
})();
