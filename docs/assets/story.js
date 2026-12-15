"use strict";

(() => {
  const $ = id => document.getElementById("story-" + id);
  const plot = $("plot");
  const svg = "http://www.w3.org/2000/svg";
  const data = window.LROMCalibrationCases.find(row => row.accession === "12785002");
  const model = window.LROMCalibration;
  const reference = data.validation[0].curve;
  const featured = window.LROM_MEASUREMENTS.filter(row => row.panel).sort((a, b) => a.panel - b.panel);
  const predictions = window.LROM_PREDICTIONS;
  const scenes = [
    {name: "Experiment", title: "One curve from decades of experiments", caption: "An EXFOR record becomes a calcium-40 angular distribution. Each point has an experimental uncertainty.", link: "local-optical.html?record=" + encodeURIComponent(data.id), action: "Open this record", duration: 9},
    {name: "Model", title: "A trial potential gives a prediction", caption: "The reduced model maps optical strengths to a cross section. Change one strength and watch the curve respond.", link: "method.html", action: "See how LROM works", duration: 9},
    {name: "Calibration", title: "The measurements constrain the potential", caption: "The browser computes a two-strength posterior for this experiment. Changing the likelihood moves the fit and its uncertainty band.", link: "calibration.html?case=12785002", action: "Run a calibration", duration: 12},
    {name: "Prediction", title: "A global fit makes predictions across nuclei", caption: "These curves use archived global posterior predictions from the paper. Choose a nucleus to inspect one.", link: "figures.html?figure4=all#paper-cross-sections", action: "Compare the paper’s curves", duration: 10},
  ];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let playing = !reducedMotion.matches;
  let presentation = false;
  let sceneIndex = -1;

  let elapsed = 0;
  let previousTime = null;
  let holdAt = null;
  let scrubbing = false;

  let grid, forward;
  const begins = scenes.map((_, index) => scenes.slice(0, index).reduce((sum, scene) => sum + scene.duration, 0));
  for (const scene of scenes) {
    const copy = document.createElement("div");
    const kicker = document.createElement("span"), heading = document.createElement("h2"), caption = document.createElement("p");
    kicker.className = "eyebrow"; kicker.textContent = scene.name;
    heading.textContent = scene.title;
    caption.className = "note"; caption.textContent = scene.caption;
    copy.inert = true; copy.setAttribute("aria-hidden","true"); copy.append(kicker,heading,caption);
    $("copy").append(copy);
    const action = document.createElement("span");
    action.className = "button secondary"; action.textContent = scene.action;
    action.inert = true; action.setAttribute("aria-hidden","true"); $("action").append(action);
  }
  const palette = ["#8dccf5", "#edab7c", "#90d4af", "#baa5ef", "#f1cf83"];
  const chart = {left: 92, right: 784, top: 48, bottom: 346};

  function add(parent, name, attributes = {}, text) {
    const node = document.createElementNS(svg, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  }

  const line = (parent, x1, y1, x2, y2, attrs = {}) =>
    add(parent, "line", {x1, y1, x2, y2, ...attrs});
  const label = (parent, x, y, value, attrs = {}) => add(parent, "text", {x, y, ...attrs}, value);
  const num = x => x.toFixed(1);
  const ease = value => {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
  };
  const mix = (a, b, t) => a + t * (b - a);

  function graph(parent, box, powers, short = false) {
    const [lo, hi] = powers;
    const x = angle => mix(box.left, box.right, angle / 180);
    const y = value => mix(box.bottom, box.top, (Math.log10(Math.max(value, 10 ** lo)) - lo) / (hi - lo));
    const axis = add(parent, "g", {class: "story-axis"});
    const clip = "story-chart-" + box.left;
    const mask = add(add(parent, "defs"), "clipPath", {id: clip});
    add(mask, "rect", {x: box.left - 3, y: box.top - 3, width: box.right - box.left + 6, height: box.bottom - box.top + 6});
    for (let p = lo; p <= hi; p++) {
      line(axis, box.left, y(10 ** p), box.right, y(10 ** p));
      const exponent = String(p).replace(/[0-9-]/g, digit => "⁻⁰¹²³⁴⁵⁶⁷⁸⁹"["-0123456789".indexOf(digit)]);
      label(axis, box.left - 12, y(10 ** p) + 5, "10" + exponent, {"text-anchor": "end"});
    }
    for (const angle of [0, 45, 90, 135, 180]) {
      line(axis, x(angle), box.top, x(angle), box.bottom);
      label(axis, x(angle), box.bottom + 24, angle + "°", {"text-anchor": "middle"});
    }
    if (!short) {
      label(axis, (box.left + box.right) / 2, box.bottom + 54, "Center-of-mass angle", {"text-anchor": "middle"});
      label(axis, 29, (box.top + box.bottom) / 2, "dσ/dΩ [mb/sr]", {"text-anchor": "middle",
        transform: `rotate(-90 29 ${(box.top + box.bottom) / 2})`});
    }
    return {axis, x, y, clip};
  }

  function path(parent, angles, values, {x, y, clip}, attrs = {}) {
    const d = angles.map((angle, i) => (i ? "L" : "M") + num(x(angle)) + "," + num(y(values[i]))).join(" ");
    return add(parent, "path", {d, fill: "none", "clip-path": `url(#${clip})`, ...attrs});
  }

  function points(parent, axes) {
    return data.observations.map(([angle, value, , , error]) => {
      const group = add(parent, "g");
      const x = axes.x(angle), y = axes.y(value);
      const whisker = line(group, 0, Math.max(chart.top, axes.y(value + error)) - y, 0,
        Math.min(chart.bottom, axes.y(value - error)) - y, {stroke: "#a6bbd4"});
      add(group, "circle", {r: 4.4, fill: "#111827", stroke: "#aee1fd", "stroke-width": 2});
      return {group, whisker, x, y};
    });
  }

  function archive() {
    const group = add(plot, "g", {class: "story-archive"});
    add(group, "path", {d: "M94 118h120l20 24h108v144H94z", fill: "#1c2943", stroke: "#637c9d", "stroke-width": 2});
    for (let i = 0; i < 4; i++) add(group, "rect", {x: 125 + i * 18, y: 159 - i * 9, width: 132,
      height: 88, rx: 6, fill: i === 3 ? "#284969" : "#172337", stroke: i === 3 ? "#8dccf5" : "#597390"});
    add(group, "path", {d: "M94 201h248v85H94z", fill: "#243654", stroke: "#637c9d", "stroke-width": 2});
    label(group, 217, 248, "EXFOR", {"text-anchor": "middle", class: "story-large"});
    const card = add(group, "g");
    add(card, "rect", {x: 340, y: 143, width: 233, height: 101, rx: 9, fill: "#162943", stroke: palette[0], "stroke-width": 2});
    label(card, 366, 182, "⁴⁰Ca + n", {class: "story-large"});
    label(card, 366, 215, "13.9 MeV · EXFOR 12785002");
    return {group, card};
  }

  function control(labelText, controlElement) {
    const wrapper = document.createElement("label");
    wrapper.append(labelText, controlElement);
    $("interaction").append(wrapper);
    return wrapper;
  }
  function posterior(mode) {
    forward ??= model.makeForward(data);
    grid ??= Array.from({length: 25 * 25}, (_, index) => {
      const ix = index % 25, iy = Math.floor(index / 25);
      const x = (ix - 12) * .08 / 12, y = (iy - 12) * .08 / 12;
      const weight = (ix === 0 || ix === 24 ? .5 : 1) * (iy === 0 || iy === 24 ? .5 : 1);
      return {x, y, weight, prediction: forward(x, y)};
    });
    const likelihood = model.makeLikelihood(data.observations, .1, mode === "tempered" ? "correlated" : mode,
      data.normalizationFraction, mode === "tempered");
    const weights = model.posterior(grid, likelihood, .04);
    const quantiles = data.plotAngles.map((_, index) => model.weightedQuantiles(
      grid.map(row => row.prediction[data.observations.length + index]), weights, [.05, .5, .95]));
    return {weights, quantiles};
  }

  function continuousStage() {
    const chartLayer=add(plot,"g");
    const chartAxes=graph(chartLayer,chart,[-1,4]);
    const measured=points(chartLayer,chartAxes);
    const trial=path(chartLayer,data.plotAngles,reference.slice(data.observations.length),chartAxes,{stroke:palette[1],"stroke-width":3.5});
    const interval=add(chartLayer,"polygon",{fill:palette[0],"clip-path":"url(#"+chartAxes.clip+")"});
    const fitted=path(chartLayer,data.plotAngles,reference.slice(data.observations.length),chartAxes,{stroke:palette[0],"stroke-width":3});
    const dataGroups=featured.map((row,i)=>{
      const group=add(chartLayer,"g",{opacity:0,"clip-path":"url(#"+chartAxes.clip+")","data-story-measurement":row.target});
      for (const [angle,value,error] of row.points) {
        if (value<=0) continue;
        const x=chartAxes.x(angle), y=chartAxes.y(value);
        line(group,x,chartAxes.y(value+error),x,chartAxes.y(value-error),{stroke:palette[i],"stroke-width":1.25});
        add(group,"circle",{cx:x,cy:y,r:4.6,fill:"#111827",stroke:palette[i],"stroke-width":2});
      }
      return group;
    });
    const readout=label(chartLayer,105,31,"");
    const folder=archive();
    const map=add(plot,"g");
    const title=label(map,70,58,"Measured isotopes",{class:"story-large"});
    line(map,66,341,457,341,{stroke:"#536783"}); line(map,66,88,66,341,{stroke:"#536783"});
    label(map,240,373,"Neutron number",{"text-anchor":"middle"});
    label(map,39,220,"Proton number",{"text-anchor":"middle",transform:"rotate(-90 39 220)"});
    const cellX=(a,z)=>74+(a-z)*2.8, cellY=z=>335-z*3.04;
    const seen=new Set();
    const cells=window.LROM_MEASUREMENTS.flatMap(({mass,z})=>{
      const key=mass+":"+z;
      if(seen.has(key))return [];seen.add(key);
      return [{x:cellX(mass,z),y:cellY(z),node:add(map,"rect",{width:8,height:8,rx:1.4,fill:"#546989"})}];
    });
    const calls=featured.map((row,i)=>add(map,"circle",{cx:cellX(row.mass,row.z),cy:cellY(row.z),r:5,fill:palette[i],stroke:"#111827","stroke-width":1.5}));
    const mapReadout=label(plot,478,88,"");
    const slider=document.createElement("input");
    Object.assign(slider,{type:"range",min:"-8",max:"8",step:".25",value:"0"});
    const weighting=document.createElement("select"), isotopes=document.createElement("select");
    for(const [value,text] of [["correlated","Correlated errors"],["independent","Independent errors"],["tempered","Divide log likelihood by the point count"]])
      weighting.add(new Option(text,value));
    featured.forEach((row,i)=>isotopes.add(new Option(row.target+" · "+row.energy+" MeV",i)));
    const controls=[null,control("Real volume strength",slider),control("Likelihood weighting",weighting),control("Archived prediction",isotopes)];
    let options=-1, lastTrial, lastBand;
    const forecast=(values,node)=>{
      node.setAttribute("d",data.plotAngles.map((angle,i)=>(i?"L":"M")+num(chartAxes.x(angle))+","+num(chartAxes.y(values[i]))).join(" "));
    };
    const band=rows=>{
      const vertices=rows.map(([lo],i)=>[chartAxes.x(data.plotAngles[i]),chartAxes.y(lo)])
        .concat(rows.map(([, ,hi],i)=>[chartAxes.x(data.plotAngles[i]),chartAxes.y(hi)]).reverse());
      interval.setAttribute("points",vertices.map(pair=>pair.map(num).join(",")).join(" "));
    };
    const opacity=(node,value)=>node.setAttribute("opacity",value);
    const onControl=()=>{pause();paintFrame(sceneIndex,elapsed);};
    slider.addEventListener("input",onControl);
    for(const select of [weighting,isotopes]) select.addEventListener("change",onControl);
    return function paintFrame(index,time){
      if(options!==index){
        options=index;
        controls.forEach((element,i)=>{if(element) element.inert=i!==index;});
      }
      const t=time-begins[index], experiment=index===0;
      const opening=experiment?ease((t-1.45)/2.4):1;
      const exit=index===3?1-ease((t-9.45)/.55):1;
      chartAxes.axis.setAttribute("opacity",opening);
      plot.style.opacity=exit;
      opacity(folder.group,experiment?1-ease((t-2)/2.2):0);
      folder.card.setAttribute("transform","translate("+(45*ease(t/1.5))+","+(-29*ease(t/1.5))+")");
      const reach=index===3?ease(t/2.5):0;
      chartLayer.setAttribute("transform","translate("+num(403*reach)+","+num(87*reach)+") scale("+mix(1,.66,reach)+")");
      chartAxes.axis.style.setProperty("--story-axis-grow",num(6*reach)+"px");
      measured.forEach(({group,whisker,x,y},i)=>{
        const amount=experiment?ease((t-1.45-i*.028)/2.25):1;
        opacity(group,amount*(1-ease((reach-.55)/.45)));
        group.setAttribute("transform","translate("+mix(446,x,amount)+","+mix(192,y,amount)+")");
        opacity(whisker,experiment?ease((t-3.3)/.8):1);
      });
      opacity(map,reach); opacity(mapReadout,ease((reach-.4)/.6));
      if(index!==3) for(const group of dataGroups) opacity(group,0);
      cells.forEach(({x,y,node})=>{
        node.setAttribute("x",mix(cellX(40,20),x,reach)-4); node.setAttribute("y",mix(cellY(20),y,reach)-4);
      });
      opacity(trial,index===1?ease(t/1.8):index===2?1-ease(t/1.8):0);
      if(index===1 && (playing||scrubbing)) slider.value=String(Math.round(20*Math.sin(Math.max(0,t-1)*.83))/4);
      if(index===2 && (playing||scrubbing)) weighting.value=t<6?"correlated":"tempered";
      if(index===3 && (playing||scrubbing)) isotopes.value=String(Math.max(0,Math.min(Math.floor((t-2)/1.6),featured.length-1)));
      if((index===1 || index===2)&&lastTrial!==slider.value){
        forward??=model.makeForward(data);
        const prediction=forward(+slider.value/100,0);
        forecast(prediction.slice(data.observations.length),trial);lastTrial=slider.value;
      }
      if(index===1){
        const amount=Number(slider.value), shift=(amount>0?"+":"")+amount.toFixed(1)+"%";
        readout.textContent="LROM prediction · volume strength "+shift+" from reference KD";
        slider.setAttribute("aria-valuetext",shift+" relative to KD");
      } else readout.textContent=index===2?"Calcium-40 · posterior cross section":"";
      if(index>=2){
        const mode=index===3?"tempered":weighting.value;
        if(!posteriorCache.has(mode))posteriorCache.set(mode,posterior(mode));
        const calibration=posteriorCache.get(mode).quantiles;
        let quantiles=calibration;
        if(index===3){
          const selected=+isotopes.value,row=featured[selected], archived=predictions.records[row.id];
          const earlier=predictions.records[featured[Math.max(0,selected-1)].id];
          const switchProgress=(playing||scrubbing)?ease((t-2-1.6*selected)/.62):1;
          mapReadout.textContent=row.target+" · "+row.energy+" MeV · archived prediction";
          calls.forEach((dot,i)=>{
            const highlight = i===selected ? (selected===0?1:switchProgress) : i===selected-1 ? 1-switchProgress : 0;
            opacity(dot,.4+.6*highlight);dot.setAttribute("r",5+3*highlight);
            opacity(dataGroups[i],highlight*ease((reach-.55)/.45));
          });
          const blend=ease((reach-.18)/.82);
          quantiles=data.plotAngles.map((angle,i)=>{
            const slot=Math.round(angle*(predictions.angles.length-1)/180);
            return ["lo95","median","hi95"].map((key,j)=>{
              const target=mix(Math.log(earlier[key][slot]),Math.log(archived[key][slot]),switchProgress);
              return Math.exp(mix(Math.log(calibration[i][j]),target,blend));
            });
          });
        } else if(t>=5.45 && t<=7.2 && (playing||scrubbing)){
          if(!posteriorCache.has("correlated"))posteriorCache.set("correlated",posterior("correlated"));
          if(!posteriorCache.has("tempered"))posteriorCache.set("tempered",posterior("tempered"));
          const a=posteriorCache.get("correlated").quantiles,b=posteriorCache.get("tempered").quantiles;
          quantiles=a.map((row,i)=>row.map((value,j)=>mix(value,b[i][j],ease((t-5.45)/1.75))));
        }
        if(lastBand!==quantiles){band(quantiles);forecast(quantiles.map(row=>row[1]),fitted);lastBand=quantiles;}
      }
      const visible=index===2?ease(t/1.8):index===3?1:0;
      opacity(interval,.23*visible);opacity(fitted,visible);
      opacity(readout,index===1||index===2?1:0);
    };
  }
  const posteriorCache = new Map();
  const paintFrame = continuousStage();


  function syncPlay() {
    $("play").textContent = playing ? "Pause" : "Play";
  }
  function pause() {
    playing = false;
    holdAt = null;
    syncPlay();
  }
  function showScene(index, time) {
    if (sceneIndex !== index) {
      sceneIndex = index;
      const scene = scenes[index];
      $("kicker").textContent = scene.name;
      $("heading").textContent = scene.title;
      $("caption").textContent = scene.caption;
      $("link").href = scene.link;
      $("link").textContent = scene.action;
      [...$("steps").children].forEach((button, i) => button.setAttribute("aria-pressed", i === index));
    }
    paintFrame(index, time);
    $("progress").value = time;
    $("progress").setAttribute("aria-valuetext", `${Math.floor(time)} seconds · ${scenes[index].name}`);
  }
  function seek(index, hold = false) {
    elapsed = begins[index] + (hold || reducedMotion.matches ? Math.min(scenes[index].duration - .05, 5) : 0);
    showScene(index, elapsed);
  }
  function advanceTo(index) {
    pause();
    if (presentation && !reducedMotion.matches) {
      playing = true;
      holdAt = begins[index] + Math.min(scenes[index].duration - .05, index === 0 ? 4.8 : 2.1);
      seek(index);
      syncPlay();
    } else seek(index, true);
  }
  scenes.forEach((scene, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = scene.name;
    button.addEventListener("click", () => advanceTo(i));
    $("steps").append(button);
  });
  $("play").addEventListener("click", () => {
    if (playing) pause();
    else { playing = true; syncPlay(); }
  });
  $("progress").addEventListener("input", event => {
    pause();
    elapsed = Number(event.target.value);
    scrubbing = true;
    showScene(begins.findLastIndex(start => elapsed >= start), elapsed);
    scrubbing = false;
  });
  $("replay").addEventListener("click", () => {
    if (presentation) { advanceTo(0); return; }
    playing = !reducedMotion.matches;
    seek(0, !playing);
    syncPlay();
  });
  $("fullscreen").addEventListener("click", async () => {
    if ($("stage").classList.contains("story-expanded")) {
      $("stage").classList.remove("story-expanded");
      presentation = false;
      $("fullscreen").textContent = "Present full screen";
    } else if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      pause();
      try { await $("stage").requestFullscreen(); }
      catch {
        presentation = $("stage").classList.toggle("story-expanded");
        $("fullscreen").textContent = presentation ? "Exit full screen" : "Present full screen";
      }
    }
  });
  document.addEventListener("fullscreenchange", () => {
    presentation = document.fullscreenElement === $("stage");
    $("fullscreen").textContent = presentation ? "Exit full screen" : "Present full screen";
  });
  $("stage").addEventListener("keydown", event => {
    if (event.key === "Escape" && $("stage").classList.contains("story-expanded")) {
      $("fullscreen").click();
      return;
    }
    if (!["ArrowLeft", "ArrowRight"].includes(event.key) || ["INPUT", "SELECT"].includes(event.target.tagName)) return;
    event.preventDefault();
    advanceTo((sceneIndex + (event.key === "ArrowRight" ? 1 : 3)) % scenes.length);
  });
  if (new URLSearchParams(location.search).has("present")) playing = false;
  syncPlay();
  seek(0, !playing);
  function animate(time) {
    const delta = previousTime === null ? 0 : Math.min((time - previousTime) / 1000, .15);
    previousTime = time;
    if (playing) {
      elapsed = holdAt === null ? (elapsed + delta) % 40 : Math.min(holdAt, elapsed + delta);
      const index = begins.findLastIndex(start => elapsed >= start);
      showScene(index, elapsed);
      if (elapsed === holdAt) pause();
    }
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
})();

