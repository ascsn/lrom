"use strict";

window.LROMKinematics = (() => {
  const records = window.LROM_MEASUREMENTS;
  const symbols = ("n H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og").split(" ");
  const label = (a, z) => (symbols[z] ?? "Z " + z) + "-" + a;
  const angles = Array.from({length: 91}, (_, i) => i * 2);
  const query = new URLSearchParams(location.search);
  const initialRecord = records.find(row => row.id === query.get("record"));
  const requested = ["a", "z", "energy"].map(key => query.has(key) ? Number(query.get(key)) : NaN);
  const initial = initialRecord ? [initialRecord.mass, initialRecord.z, initialRecord.energy]
    : requested.every(Number.isFinite) ? requested : [40, 20, 13.9];
  const hasData = new Set(records.map(row => row.z + "," + (row.mass - row.z)));
  const supported = ([a,z,e]) => a-z>=10 && a-z<=126 && z>=12 && z<=83 && e>=5 && e<=30;
  const superscript = n => "10" + String(n).replace(/[-0-9]/g, c => "⁻⁰¹²³⁴⁵⁶⁷⁸⁹"["-0123456789".indexOf(c)]);
  const x = n => 37 + 3.12*n, y = z => 318 - 2.48*z;

  function make(figure, tag, attrs, text) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    figure.append(node);
    return node;
  }

  function drawNuclideBackdrop(target, nuclei = window.LROM_NUCLIDES, compact = false) {
    const layers = {observed: [], mass: [], stable: []};
    for (const [n, z, mass, stable] of nuclei) {
      layers[stable ? "stable" : mass ? "mass" : "observed"].push(
        `M${(x(n) - 1.37).toFixed(2)} ${(y(z) - 1.05).toFixed(2)}h2.74v2.10h-2.74z`);
    }
    for (const [kind, paths] of Object.entries(layers))
      make(target, "path", {d: paths.join(""), class: "nuclide-" + kind});
    for (const n of compact ? [0,60,120,175] : [0,25,50,75,100,125,150,175])
      make(target, "text", {x:x(n),y:338,"text-anchor":"middle"}, n);
    for (const z of compact ? [0,60,118] : [0,20,40,60,80,100,118])
      make(target, "text", {x:29,y:y(z)+4,"text-anchor":"end"}, z);
    if (!compact) {
      make(target, "text", {x:315,y:359,"text-anchor":"middle"}, "Neutron number N");
      make(target, "text", {x:10,y:95,transform:"rotate(-90 10 95)","text-anchor":"end"}, "Proton number Z");
    }
    return {x, y};
  }

  function picker(root, onChange, {chart, selectable = () => true} = {}) {
    const [neutrons, protons, energy] = [...root.querySelectorAll("input")];
    const isotope = root.querySelector("output");
    const dialog = root.querySelector("dialog"), figure = dialog.querySelector("svg");
    const miniature = root.querySelector("[data-nuclide-dock]");
    const stars = [];
    function state() {
      if (![neutrons, protons, energy].every(input => input.value !== "" && input.checkValidity())) return null;
      return [+neutrons.value + +protons.value, +protons.value, +energy.value];
    }
    function mark(next) {
      const [a,z,e] = next;
      isotope.value = label(a,z) + " · " + e.toFixed(2) + " MeV";
      for (const star of stars) {
        star.setAttribute("x", x(a-z));
        star.setAttribute("y", y(z)+4);
      }
    }
    function update() {
      const next = state();
      if (!next) return;
      mark(next);
      onChange(next);
    }
    function set(a, z, e, notify = true) {
      neutrons.value = a - z;
      protons.value = z;
      energy.value = e;
      const next = state();
      if (next) {
        if (notify) update();
        else mark(next);
      }
    }
    function map(target, compact) {
      const add = (tag, attrs, text) => make(target, tag, attrs, text);
      const nuclei = chart?.() ?? window.LROM_NUCLIDES;
      drawNuclideBackdrop(target, nuclei, compact);
      const tiles = new Map();
      for (const [n,z] of nuclei) {
        const key = z + "," + n, data = hasData.has(key);
        if (data) add("circle", {cx:x(n),cy:y(z),r:compact?2.4:1.8,class:"nuclide-data"});
        tiles.set(key,[n,z,data]);
      }
      if (!compact) {
        const cells = add("g", {class:"nuclide-targets"});
        for (const [n,z,data] of tiles.values()) {
          if (!data && !selectable(n,z)) continue;
          const attrs={x:x(n)-1.56,y:y(z)-1.24,width:3.12,height:2.48,fill:"transparent",
            "data-n":n,"data-z":z,"aria-label":label(n+z,z)+(data?", scattering data available":"")};
          if (data) Object.assign(attrs,{tabindex:0,role:"button"});
          const cell=make(cells,"rect",attrs);
          make(cell,"title",{},attrs["aria-label"]);
        }
        function select(event) {
          const cell=event.target.closest("[data-n]");
          if (!cell) return;
          const n=+cell.dataset.n,z=+cell.dataset.z;
          const e=+energy.value || 13.9;
          const candidates=records.filter(row=>row.z===z&&row.mass===n+z);
          const measured=candidates.find(row=>row.energy===e);
          const fallback=candidates.filter(row=>row.energy>=+energy.min&&row.energy<=+energy.max)
            .sort((l,r)=>Math.abs(l.energy-e)-Math.abs(r.energy-e))[0];
          set(n+z,z,(measured??fallback)?.energy??e);
          dialog.close();
        }
        cells.addEventListener("click",select);
        cells.addEventListener("keydown",event=>{if (["Enter"," "].includes(event.key)) {event.preventDefault();select(event);}});
      }
      stars.push(add("text", {"text-anchor":"middle",class:"nuclide-star","pointer-events":"none","font-size":compact?27:17}, "★"));
    }
    if (miniature) map(miniature,true);
    root.querySelector("[data-open-nuclides]").addEventListener("click", () => {
      if (!figure.firstChild || chart) {
        if (figure.firstChild) stars.pop();
        figure.replaceChildren();
        map(figure,false);
      }
      mark(state() ?? initial);
      dialog.showModal();
    });
    for (const input of [neutrons, protons, energy]) input.addEventListener("input", update);
    const [a,z,e] = initial;
    set(a,z,Math.min(+energy.max,Math.max(+energy.min,e)),false);
    if (!state()) set(40,20,13.9,false);
    return {state, set};
  }

  return {records, label, angles, initial, initialRecord, superscript, supported, picker, drawNuclideBackdrop};
})();


