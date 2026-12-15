"use strict";

(() => {
  const $ = id => document.getElementById("local-" + id);
  const kd = LROMGlobalKD, data = LROMGlobalKDData, kin = LROMKinematics;
  const colors = ["#8dccf5", "#ee9297", "#edab7c", "#90d4af", "#baa5ef"];
  const names = ["Real volume", "Imaginary volume", "Surface absorption", "Real spin–orbit", "Imaginary spin–orbit"];
  const groups = [[2,3,4,5,6,7,8,9,10,11,12,13], [14,15,16,17], [18,19,20,21,22,23,24,25,26,27,28], [29,30,31,32,33,34], [35,36], [0,1]];
  const equations = ["−Vᵥ f(r; Rᵥ, aᵥ)", "−i Wᵥ f(r; Rᵥ, aᵥ)", "4i aᴅ Wᴅ f′(r; Rᴅ, aᴅ)", "Vₛₒ f′(r; Rₛₒ, aₛₒ) / r × ℓ·σ", "i Wₛₒ f′(r; Rₛₒ, aₛₒ) / r × ℓ·σ"];
  const kdEquations = ["Vᵥ = (v₁ − v₂δ − v₃A) × cubic in (E − Eꜰ)", "Wᵥ = w₁ (E − Eꜰ)² / [(E − Eꜰ)² + w₂²]", "Wᴅ = d₁ (E − Eꜰ)² exp[−d₂(E − Eꜰ)] / [(E − Eꜰ)² + d₃²]", "Vₛₒ = vₛₒ₁ exp[−vₛₒ₂(E − Eꜰ)]", "Wₛₒ = wₛₒ₁ (E − Eꜰ)² / [(E − Eꜰ)² + wₛₒ₂²]", "Eꜰ = ε₀ + ε₁ A"];
  const log = v => v > 0 ? Math.log10(v) : NaN;
  const zip = (xs, ys) => Array.from(ys, (y, i) => [xs[i], log(y)]);
  const coefficient = [...data.coefficients];
  const catalog = new Map(kin.records.map(row => [row.id, row]));
  const {chart,keys,predict,model} = LROMExplorerEmulator;
  const edits = {};
  const known = new Map(window.LROM_NUCLIDES.map(row => [row[0]+","+row[1],row]));
  const liveNuclei = new Set(chart.map(([n,z])=>n+","+z));
  for (const [n,z,,extrapolated] of chart) {
    if (!known.has(n+","+z)) known.set(n+","+z,[n,z,Number(!extrapolated),0]);
  }
  const liveChart = [...known.values()];
  let mode="local", selected, previous=[], frame, sliders=[];
  let referenceCase, liveResult, failed, request, pendingKey="";
  const picker = kin.picker($("kinematics"), updateKinematics, {chart:()=>liveChart, selectable:(n,z)=>liveNuclei.has(n+","+z)});

  for (const [i, name] of names.entries()) {
    const item = document.createElement("span");
    item.style.color = colors[i]; item.append(document.createElement("i"), name); $("legend").append(item);
  }
  function updateKinematics(next, preserveRecord = false) {
    const [a, z, energy] = next;
    const sameNucleus = a === previous[0] && z === previous[1];
    previous = next;
    $("energy").value = energy;
    if (!sameNucleus) {
      $("record").replaceChildren(new Option("None", ""), ...kin.records.filter(row => row.mass === a && row.z === z)
        .map(row => new Option(row.energy + " MeV · " + row.accession, row.id)));
    }
    if (!preserveRecord && (!sameNucleus || selected?.energy !== energy)) {
      $("record").value = kin.records.find(row => row.mass === a && row.z === z && row.energy === energy)?.id ?? "";
    }
    selected = catalog.get($("record").value);
    updateCalibrationLink();
    refresh();
  }
  function updateCalibrationLink() {
    const [a,z,energy] = previous;
    const fitCase = selected ? [selected.mass,selected.z,selected.energy] : previous;
    const supported = kin.supported(fitCase);
    const link = $("calibrate");
    if (supported) {
      const query = selected ? new URLSearchParams({record:selected.id}) : new URLSearchParams({a,z,energy,data:"synthetic"});
      link.href = "calibration.html?" + query;
      link.removeAttribute("aria-disabled");
      link.removeAttribute("role");
    } else {
      link.removeAttribute("href");
      link.setAttribute("role","link");
      link.setAttribute("aria-disabled","true");
    }
    $("calibrate-pseudo").hidden = Boolean(selected);
    $("calibrate-unavailable").hidden = supported;
  }
  function buildControls() {
    const reference = referenceCase?.data.optical_parameters;
    if (mode === "local" && !reference) { sliders=[]; $("parameters").replaceChildren(); }
    const global = mode === "global";
    $("mode-local").setAttribute("aria-pressed", String(!global));
    $("mode-global").setAttribute("aria-pressed", String(global));
    $("mode-note").textContent = global
      ? "The KD coefficients stay fixed as the isotope or energy changes. The equations give new local parameters."
      : "Changing isotope or energy preserves your absolute slider edits. The other terms follow standard KD.";
    $("reset").textContent = global ? "Reset global KD coefficients" : "Reset local potential to KD";
    if (!global && !reference) return;
    const nodes = (global ? groups : names.map((_, i) => [3*i,3*i+1,3*i+2])).map((indices, group) => {
      const section = document.createElement("details"), title = document.createElement("summary"), fields = document.createElement("div");
      section.open = group === 0;
      const notes = document.createElement("p");
      notes.className = "note";
      notes.textContent = global ? kdEquations[group] : "Woods–Saxon term " + equations[group];
      title.textContent = names[group] ?? "Reference energy"; title.style.color = colors[group] ?? "";
      fields.className = "local-parameters";
      section.append(title, notes, fields);
      for (const i of indices) {
        const label = document.createElement("label"), input = document.createElement("input"), out = document.createElement("output");
        const name = global ? data.names[i] : kd.localLabels[i].join(" · ");
        const center = global ? data.coefficients[i] : reference[keys[i]];
        const span = Math.max(.001, Math.abs(center) * (global ? .15 : data.localHalfWidths[i]));
        const value = global ? coefficient[i] : (edits[keys[i]] ?? center);
        const min = global || i % 3 === 0 ? center-span : Math.max(.001,center-span);
        Object.assign(input, {type:"range",min:Math.min(min,value),max:Math.max(center+span,value),step:"any",value});
        input.style.accentColor = colors[group] ?? "";
        if (!global) input.dataset.localKey = keys[i];
        input.addEventListener("input", () => { if (global) coefficient[i]=+input.value; else edits[keys[i]]=+input.value; out.value = (+input.value).toPrecision(5); refresh(); });
        out.value = (+input.value).toPrecision(5);
        label.append(name, out, input); fields.append(label);
      }
      return section;
    });
    sliders = nodes; $("parameters").replaceChildren(...nodes);
  }
  function overrides() {
    if (mode === "local") return edits;
    const [a,z,energy] = previous;
    if (!coefficient.some((value,i) => value !== data.coefficients[i])) return {};
    const nominal = kd.local(data.coefficients, [a,z,energy]);
    const edited = kd.local(coefficient, [a,z,energy]);
    return Object.fromEntries(keys.flatMap((name,i) => edited[i] === nominal[i] ? [] : [[name,edited[i]]]));
  }

  function cancelRequest() {
    request?.abort();
    request = null;
    pendingKey = "";
  }

  async function requestLive(wanted) {
    if (!wanted) {
      if (pendingKey) cancelRequest();
      return;
    }
    const [a,z,energy_mev] = previous, N=a-z;
    const payload = {Z:z,N,energy_mev};
    const caseKey = JSON.stringify([model,payload]);
    const optical_parameters = overrides();
    const edited = Object.keys(optical_parameters).length > 0;
    const liveKey = edited ? JSON.stringify([model,{...payload,optical_parameters}]) : caseKey;
    if (liveKey === pendingKey) return;
    cancelRequest();
    if (liveKey === liveResult?.key) {
      failed = null;
      return;
    }
    if (liveKey === failed?.key) return;
    failed = null;
    const signal = new AbortController();
    request = signal;
    pendingKey = liveKey;
    try {
      const standard = referenceCase?.key === caseKey
        ? Promise.resolve(referenceCase.data) : predict(payload, signal.signal);
      const [baseline, curve] = await Promise.all([
        standard, edited ? predict({...payload,optical_parameters},signal.signal) : standard,
      ]);
      if (signal.signal.aborted) return;
      referenceCase = {key:caseKey,data:baseline};
      liveResult = {key:liveKey, baseline, curve};
      syncLocalControls(baseline.optical_parameters);
    } catch (error) {
      if (signal.signal.aborted) return;
      failed = {key:liveKey,message:error.message};
    }
    request = null;
    pendingKey = "";
    refresh();
  }

  function syncLocalControls(reference) {
    if (mode !== "local") {
      if (!sliders.length) buildControls();
      return;
    }
    if (!sliders.length) buildControls();
    for (const input of $("parameters").querySelectorAll("input[data-local-key]")) {
      const name = input.dataset.localKey;
      if (Object.hasOwn(edits,name)) continue;
      const center = reference[name];
      const span = Math.max(.001, Math.abs(center)*data.localHalfWidths[keys.indexOf(name)]);
      input.min = keys.indexOf(name)%3 === 0 ? center-span : Math.max(.001,center-span);
      input.max = center+span;
      input.value = center;
      input.previousElementSibling.value = center.toPrecision(5);
    }
  }

  function refresh() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {

      const live = $("view").value === "live";
      const [a,z,e] = previous;
      requestLive(live);
      const current = live ? liveResult : null;
      const lastCurve = liveResult?.curve;
      const matchingPotential = lastCurve?.A === a && lastCurve.Z === z && lastCurve.energy_mev === e;
      const omega = (live ? lastCurve : matchingPotential) ? keys.map(name => lastCurve.optical_parameters[name]) : null;
      $("plot-title").textContent = !live && selected ? selected.target + " · " + selected.energy.toFixed(2) + " MeV"
        : current?.curve ? current.curve.isotope + " · " + current.curve.energy_mev.toFixed(2) + " MeV"
          : kin.label(a,z) + " · " + e.toFixed(2) + " MeV";
      const archived = selected && (LROM_PREDICTIONS.records[selected.id] ?? LROM_CORPUS_PREDICTIONS.records[selected.id]);
      const archivedAngles = selected?.panel ? LROM_PREDICTIONS.angles : LROM_CORPUS_PREDICTIONS.angles;
      const show = $("view").value;
      const bounds = [+$("ymin").value, +$("ymax").value], potentialBounds = [+$("pmin").value, +$("pmax").value];
      if (bounds[0] >= bounds[1] || potentialBounds[0] >= potentialBounds[1] ||
          !["ymin","ymax","pmin","pmax"].every(id => $(id).value !== "" && $(id).checkValidity())) {
        $("status").textContent = "Enter ordered minimum and maximum plot bounds."; return;
      }
      const series = [], bands = [];
      const curve = current?.curve, baseline = current?.baseline;
      if (curve) {
        series.push({color:colors[0], points:zip(curve.angles_cm_deg,curve.dsigma_mb_sr)});
        series.push({color:"#9baac3",dash:"6 4",width:1.4,points:zip(baseline.angles_cm_deg,baseline.dsigma_mb_sr)});
      } else if (!live && archived && show === "draws") {
        for (const [i, draw] of (LROM_CORPUS_PREDICTIONS.individual[selected.id] ?? []).entries())
          series.push({color:colors[i % colors.length], points:zip(LROM_CORPUS_PREDICTIONS.angles,draw)});
      } else if (!live && archived) {
        const keys = show === "optical" ? ["opticalLo95","opticalLo68","opticalMedian","opticalHi68","opticalHi95"] : ["lo95","lo68","median","hi68","hi95"];
        const [outerLo,lo,median,hi,outerHi] = keys.map(key => archived[key]);
        if (median) {
          series.push({color:colors[0],points:zip(archivedAngles,median)});
          bands.push({color:colors[0],opacity:.15,lower:zip(archivedAngles,outerLo),upper:zip(archivedAngles,outerHi)},
            {color:colors[0],opacity:.28,lower:zip(archivedAngles,lo),upper:zip(archivedAngles,hi)});
        }
      }
      const floor = 10 ** bounds[0];
      const dots = selected && (!live || (curve ? selected.mass===curve.A && selected.z===curve.Z && selected.energy===curve.energy_mev : selected.energy===e))
        ? selected.points.flatMap(([x,y,error]) => y > 0 ? [{x,y:log(y),yLow:log(Math.max(floor,y-error)),yHigh:log(y+error),size:2.5,color:"#f6ebd9",open:true}] : []) : [];
      const ticks = Array.from({length:bounds[1]-bounds[0]+1},(_,i) => [bounds[0]+i,kin.superscript(bounds[0]+i)]);
      CompanionPlot.draw($("curve"), {x:[0,180],y:bounds,xLabel:"Center-of-mass angle [deg]",yLabel:"dσ/dΩ [mb/sr]",yTicks:ticks,series,bands,dots});
      const labels = [];
      if (curve) labels.push(["Current potential", colors[0], ""]);
      if (baseline) labels.push(["KD (LROM)", "#9baac3", "dashed"]);
      if (!live && series.length) labels.push([show==="draws" ? "Posterior draws" : "Posterior median", colors[0], ""]);
      if (!live && bands.length) labels.push(["68% and 95% intervals", colors[0], ""]);
      if (dots.length) labels.push(["EXFOR measurements", "#f6ebd9", "dot"]);
      $("cross-legend").replaceChildren(...labels.map(([name,color,style]) => {
        const item = document.createElement("span"), swatch = document.createElement("i");
        swatch.className = style; item.style.color = color; item.append(swatch,name); return item;
      }));
      $("reset").disabled = mode === "local" && !referenceCase;
      $("status").textContent = live
        ? failed ? failed.message + (curve ? " Showing the last successful prediction." : "")
          : pendingKey ? (curve ? "Updating the live cross section…" : "Computing the live cross section…")
          : curve ? curve.angles_cm_deg.length+" angles · 0°–180° · Three-window LROM"+(curve.mass_extrapolated?" · AME2020 extrapolated mass":"")
            : "Computing the live cross section…"
        : archived ? "Manuscript calibration at the selected record’s isotope and energy." : "Select a measured record to view its posterior predictions.";
      $("download").hidden = !archived;
      if (archived) $("download").href = window.LROM_SITE_CONFIG.releaseAsset(selected.id.replaceAll(":","_") + ".csv.gz");

      const ws = (r, a, b) => 1 / (1 + Math.exp((r-a)/b));
      const radial = Array.from({length:120},(_,i) => {
        const r=(i+1)*.1;
        return (omega ?? []).filter((_,j) => j%3===0).map((value,j) => {
          const width=omega[j*3+2], f=ws(r,omega[j*3+1],width);
          return [r, -value * (j < 2 ? f : j===2 ? 4*f*(1-f) : 2*f*(1-f)/(r*width))];
        });
      });
      CompanionPlot.draw($("potential"), {x:[0,12],y:potentialBounds,xLabel:"Radius [fm]",yLabel:"Potential term [MeV]",
        series:omega ? colors.map((color,i)=>({color,points:radial.map(row=>row[i])})) : []});
    });
  }
  for (const id of ["local","global"]) $("mode-"+id).addEventListener("click",()=>{ mode=id; buildControls(); refresh(); });
  $("reset").addEventListener("click",()=>{ if (mode==="local") for (const name of Object.keys(edits)) delete edits[name]; else coefficient.splice(0,coefficient.length,...data.coefficients); buildControls(); refresh(); });
  $("energy").addEventListener("input",()=>{ const [a,z]=previous; picker.set(a,z,+$("energy").value); });
  $("record").addEventListener("change",()=>{
    selected=catalog.get($("record").value);
    if (selected && selected.energy >= 5 && selected.energy <= 100) {
      picker.set(selected.mass,selected.z,selected.energy,false); updateKinematics(picker.state(),true);
    } else {
      if (selected) $("view").value="predictive";
      updateCalibrationLink();
      refresh();
    }
  });
  $("view").addEventListener("input",()=>{failed=null; refresh();});
  for (const id of ["ymin","ymax","pmin","pmax"]) $(id).addEventListener("input",refresh);
  buildControls();
  updateKinematics(picker.state());
    if (kin.initialRecord) {
    if (kin.initialRecord.energy > 30) $("view").value="predictive";
    $("record").value=kin.initialRecord.id;
    $("record").dispatchEvent(new Event("change"));
  }
})();









