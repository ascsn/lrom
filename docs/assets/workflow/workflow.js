"use strict";

const nodeById = new Map(WORKFLOW.map(step => [step.id, step]));
const buttons = new Map();
const diagram = document.querySelector(".workflow-diagram");
const themes = [["explorer","Explorer"],["blue","Blue light"],["paper","Paper"]];
function token(name) {
  return getComputedStyle(diagram).getPropertyValue(name).trim();
}
function palette() {
  return token("--plots").split(",").map(color => color.trim());
}
const trainingEdges = ["setup:solver", "solver:basis", "solver:fit", "basis:fit", "fit:model"];
const routes = {
  wave: [...trainingEdges,"model:diagnostics","diagnostics:paper"],
  cross: [...trainingEdges,"model:cross","cross:diagnostics","diagnostics:paper","diagnostics:web","model:web"],
  bayes: [...trainingEdges,"model:cross","cross:prepared","data:prepared","settings:prepared",
    "prepared:bayes","settings:bayes",
    "bayes:diagnostics","diagnostics:paper","diagnostics:web"],
};
const laneTitles = {training:"Full-order snapshots",reduction:"Reduced coordinates and equations",
  model:"Trained emulator",prediction:"Observables and calibration inputs",
  prepared:"Likelihood preparation",inference:"Inference",
  diagnostics:"Analysis",results:"Publication"};
let selected = null;
let route = "all";
let showArrowLabels = true;
const get = id => document.getElementById(id);
const paperImage = get("paper-example");

function tone(step) {
  if (["data","settings","prepared","bayes"].includes(step.id)) return "calibrate";
  if (step.lane === "results" || step.lane === "diagnostics") return "results";
  return step.lane === "prediction" ? "predict" : "train";
}

function element(tag, text, className) {
  const result = document.createElement(tag);
  if (text) result.textContent = text;
  if (className) result.className = className;
  return result;
}

function formatTick(number) {
  if (number !== 0 && (Math.abs(number) < .01 || Math.abs(number) >= 10000)) {
    return number.toExponential(1);
  }
  return Number(number.toPrecision(3)).toString();
}

function prepareCanvas(canvas) {
  const bounds = canvas.getBoundingClientRect();
  const [w, h] = [bounds.width, bounds.height];
  if (!w || !h) return null;
  const resolution = Math.max(2, window.devicePixelRatio || 1);
  const pixels = [Math.round(w * resolution), Math.round(h * resolution)];
  if (canvas.width !== pixels[0] || canvas.height !== pixels[1]) {
    [canvas.width, canvas.height] = pixels;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(resolution, 0, 0, resolution, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return {ctx, w, h};
}

function drawChart(canvas, item, mini = false) {
  const drawing = prepareCanvas(canvas);
  if (!item || !drawing) return;
  const {ctx,w,h} = drawing;
  if (item.joint) {
    drawCorner(ctx,w,h,item,mini);
    return;
  }
  const unit = Math.min(1,w/560);
  const left = mini ? 5 : 72*unit, right = w - (mini ? 5 : 26*unit);
  const top = mini ? 5 : 21*unit, bottom = h - (mini ? 6 : 48*unit);
  const transform = y => item.log ? Math.log10(Math.max(y, 1e-10)) : y;
  const allX = item.series.flatMap(s => s.x);
  const allY = item.series.flatMap(s => s.y.flatMap((value, i) => {
    if (!s.errors) return [transform(value)];
    const lower = value - s.errors[i];
    return lower > 0 || !item.log
      ? [transform(lower), transform(value + s.errors[i])]
      : [transform(value), transform(value + s.errors[i])];
  }));
  const xmin = Math.min(...allX), xmax = Math.max(...allX);
  let ymin = Math.min(...allY), ymax = Math.max(...allY);
  const pad = (ymax - ymin || 1) * .07;
  ymin -= pad; ymax += pad;
  const x = a => left + (right-left) * (a-xmin) / (xmax-xmin || 1);
  const y = a => bottom - (bottom-top) * (transform(a)-ymin) / (ymax-ymin);
  ctx.strokeStyle = token("--line");
  ctx.lineWidth = 1;
  ctx.fillStyle = token("--muted");
  ctx.font = (15*unit) + "px " + token("--body");
  for (let i = 0; i <= (mini ? 0 : 4); i++) {
    const yy = mini ? bottom : bottom - (bottom-top) * i/4;
    ctx.beginPath();
    ctx.moveTo(left, yy);
    ctx.lineTo(right, yy);
    ctx.stroke();
    if (!mini) {
      const value = ymin + (ymax-ymin)*i/4;
      ctx.textAlign = "right";
      ctx.fillText(formatTick(item.log ? 10**value : value), left-7*unit, yy+5*unit);
    }
  }
  if (!mini) {
    ctx.textAlign = "center";
    for (let i = 0; i <= 4; i++) {
      ctx.fillText(formatTick(xmin + (xmax-xmin)*i/4), left + (right-left)*i/4, bottom+20*unit);
    }
    ctx.fillText(item.xLabel, (left+right)/2, h-6);
    ctx.save();
    ctx.translate(15*unit, (top+bottom)/2);
    ctx.rotate(-Math.PI/2);
    ctx.fillText(item.yLabel, 0, 0);
    ctx.restore();
  }
  const colors = palette();
  item.series.forEach((series, index) => {
    ctx.lineWidth = mini ? 1.5 : 2.2;
    ctx.strokeStyle = ctx.fillStyle = colors[index % colors.length];
    const dash = !series.points && index > 0 && item.series.length <= 3;
    if (series.errors) {
      const cap = mini ? 2 : 4*unit;
      ctx.beginPath();
      series.x.forEach((value, i) => {
        const xx = x(value), high = y(series.y[i] + series.errors[i]);
        const low = Math.min(bottom, y(series.y[i] - series.errors[i]));
        ctx.moveTo(xx, high); ctx.lineTo(xx, low);
        ctx.moveTo(xx-cap, high); ctx.lineTo(xx+cap, high);
        ctx.moveTo(xx-cap, low); ctx.lineTo(xx+cap, low);
      });
      ctx.stroke();
    }
    if (dash) ctx.setLineDash(index === 1 ? [7, 5] : [2, 4]);
    ctx.beginPath();
    series.x.forEach((value, i) => {
      const xx = x(value), yy = y(series.y[i]);
      if (series.points) {
        const r = mini ? 1.5 : 3.2*unit;
        ctx.moveTo(xx+r, yy);
        ctx.arc(xx, yy, r, 0, Math.PI*2);
      } else if (i === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    });
    if (series.points) ctx.fill(); else ctx.stroke();
    ctx.setLineDash([]);
  });
}

function drawCorner(ctx,w,h,item,mini) {
  const gap = mini ? 3 : 22;
  const size = Math.min((w-(mini ? 16 : 85))/2, (h-(mini ? 9 : 64))/2);
  const x = (w-2*size-gap)/2, y = mini ? 3 : 8;
  const colors = palette();
  const nx = item.joint.length, ny = item.joint[0].length;
  const mx = item.joint.map(row => row.reduce((a,b) => a+b,0));
  const my = Array.from({length:ny}, (_,j) => item.joint.reduce((sum,row) => sum+row[j],0));
  const max = Math.max(...item.joint.flat());
  const jointY = y+size+gap, etaX = x+size+gap;
  ctx.strokeStyle = token("--line");
  ctx.lineWidth = 1;
  for (const [left,top] of [[x,y],[x,jointY],[etaX,jointY]]) ctx.strokeRect(left,top,size,size);
  ctx.fillStyle = colors[0];
  item.joint.forEach((row,i) => row.forEach((weight,j) => {
    ctx.globalAlpha = Math.sqrt(weight/max);
    ctx.fillRect(x+i*size/nx,jointY+(ny-j-1)*size/ny,size/nx+.15,size/ny+.15);
  }));
  ctx.globalAlpha = 1;
  for (const [values,left,top,color] of [[mx,x,y,colors[0]],[my,etaX,jointY,colors[1]]]) {
    const peak = Math.max(...values);
    ctx.strokeStyle = color;
    ctx.lineWidth = mini ? 1.25 : 2;
    ctx.beginPath();
    values.forEach((value,i) => {
      const xx = left+i*size/values.length;
      const yy = top+size*(1-.9*value/peak);
      if (i) ctx.lineTo(xx,yy); else ctx.moveTo(xx,yy);
      ctx.lineTo(xx+size/values.length,yy);
    });
    ctx.stroke();
  }
  if (mini) return;
  ctx.font = "12px " + token("--body");
  ctx.fillStyle = token("--muted");
  for (const [label,range,left] of [[item.xLabel,item.xRange,x],[item.yLabel,item.yRange,etaX]]) {
    ctx.textAlign = "left";
    ctx.fillText(range[0],left,jointY+size+13);
    ctx.textAlign = "right";
    ctx.fillText(range[1],left+size,jointY+size+13);
    ctx.textAlign = "center";
    ctx.fillText(label,left+size/2,jointY+size+29);
  }
  ctx.save();
  ctx.translate(x-25,jointY+size/2);
  ctx.rotate(-Math.PI/2);
  ctx.fillText(item.yLabel,0,0);
  ctx.restore();
}

function drawSymbol(canvas, name) {
  const drawing = prepareCanvas(canvas);
  if (!drawing) return;
  const {ctx,w,h} = drawing;
  const scale = Math.min(w/120,h/66);
  ctx.translate(w/2,h/2);
  ctx.scale(scale,scale);
  const [blue,orange,green] = palette();
  const path = (points,color,width=1.9) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.beginPath();
    points.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.stroke();
  };
  if (name === "controls") {
    for (const [y,x,color] of [[-17,-13,blue],[0,17,orange],[17,-2,green]]) {
      path([[-34,y],[34,y]],token("--line"),2);
      path([[-34,y],[x,y]],color,2);
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x,y,4,0,2*Math.PI); ctx.fill();
    }
  } else if (name === "diagnostics") {
    path([[-39,-21],[-39,20],[36,20]],token("--line"));
    path([[-36,8],[-26,0],[-15,-13],[-3,-6],[8,3],[19,-8],[34,-4]],blue);
    path([[-36,12],[-23,0],[-14,-8],[-2,-4],[8,8],[19,-5],[34,0]],orange);
    ctx.strokeStyle = green;
    ctx.beginPath(); ctx.arc(15,-6,16,0,2*Math.PI); ctx.stroke();
    path([[27,7],[42,21]],green,3);
  } else if (name === "paper") {
    path([[-24,-27],[13,-27],[24,-16],[24,27],[-24,27],[-24,-27]],blue);
    path([[13,-27],[13,-16],[24,-16]],blue);
    path([[-16,-15],[5,-15]],orange);
    path([[-16,-8],[-16,9],[15,9]],token("--line"));
    path([[-13,4],[-7,0],[-1,3],[6,-5],[12,-2]],green);
    path([[-16,16],[16,16]],orange);
  } else if (name === "batches") {
    for (const [x,y,color] of [[-32,-13,blue],[-32,13,blue],[-10,0,orange],[25,0,green]]) {
      ctx.strokeStyle = color;
      ctx.strokeRect(x-7,y-7,14,14);
    }
    path([[-25,-13],[-20,-13],[-20,0],[-17,0]],blue);
    path([[-25,13],[-20,13],[-20,0]],blue);
    path([[-3,0],[18,0]],orange);
    path([[33,-3],[39,1],[47,-7]],green);
  } else {
    path([[-36,-23],[36,-23],[36,19],[-36,19],[-36,-23]],blue);
    path([[-36,-14],[36,-14]],token("--line"));
    path([[-27,6],[-17,-4],[-6,-1],[6,9],[16,5],[27,2]],green);
    path([[-40,25],[40,25]],blue,2.5);
    path([[-30,-19],[-29,-19],[-24,-19]],orange);
  }
}

function neutronInset(canvas) {
  const ctx = canvas.getContext("2d");
  const {width,height} = canvas.getBoundingClientRect();
  ctx.save();
  const scale = Math.min(1,width/185);
  ctx.translate(width-181*scale, (height-48*scale)/2);
  ctx.scale(scale,scale);
  ctx.strokeStyle = token("--train");
  ctx.fillStyle = token("--white");
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(153, 24, 16, 0, 2*Math.PI); ctx.fill(); ctx.stroke();
  [[149,19],[158,24],[149,29]].forEach(([x,y]) => {
    ctx.fillStyle = token("--train");
    ctx.beginPath(); ctx.arc(x,y,3.7,0,2*Math.PI); ctx.fill();
  });
  ctx.fillStyle = token("--calibrate");
  ctx.beginPath(); ctx.arc(107, 24, 3, 0, 2*Math.PI); ctx.fill();
  ctx.strokeStyle = token("--calibrate");
  ctx.beginPath(); ctx.moveTo(113,24); ctx.lineTo(132,24);
  ctx.lineTo(127,21); ctx.moveTo(132,24); ctx.lineTo(127,27); ctx.stroke();
  ctx.restore();
}

function thumbnail(canvas, step) {
  if (step.mini) {
    drawSymbol(canvas,step.mini);
    return;
  }
  let chart = WORKFLOW_CURVES[step.chart];
  if (chart.miniFromAngle) {
    const [data] = chart.series;
    const start = data.x.findIndex(angle => angle >= chart.miniFromAngle);
    if (start >= 0 && start < data.x.length-1) {
      chart = {...chart,series:[{...data,x:data.x.slice(start),y:data.y.slice(start),
        errors:data.errors.slice(start)}]};
    }
  }
  drawChart(canvas, chart, true);
  if (step.id === "setup") neutronInset(canvas);
}

function setRoute(id) {
  route = id;
  document.querySelectorAll("[data-route]").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.route === route));
  });
  buttons.forEach((button, key) => {
    const active = route === "all" || routes[route].some(edge => edge.split(":").includes(key));
    button.classList.toggle("outside-route", !active);
  });
  drawConnections();
}

function drawConnections() {
  const canvas = get("connectors");
  const map = get("map").getBoundingClientRect();
  if (getComputedStyle(canvas).display === "none" || !map.width) return;
  const {ctx} = prepareCanvas(canvas);
  const inset = parseFloat(getComputedStyle(get("map")).getPropertyValue("--section-space"));
  const end = map.width - parseFloat(getComputedStyle(get("map")).getPropertyValue("--artifact-space"));
  const labels = [];
  const coords = id => {
    const rect = buttons.get(id).getBoundingClientRect();
    return {left:rect.left-map.left, right:rect.right-map.left, top:rect.top-map.top,
            bottom:rect.bottom-map.top, mx:(rect.left+rect.right)/2-map.left,
            my:(rect.top+rect.bottom)/2-map.top};
  };
  CONNECTIONS.forEach(([from,to]) => {
    const edge = from + ":" + to;
    const focused = selected === from || selected === to;
    const active = route !== "all" && routes[route].includes(edge);
    const a = coords(from), b = coords(to);
    const same = Math.abs(a.top-b.top) < 2;
    const offset = { "cross:prepared":-29, "settings:prepared":29, "solver:basis":-22,
      "solver:fit":22, "fit:model":20, "diagnostics:paper":-24, "diagnostics:web":24 }[edge] || 0;
    const dest = to === "model" || to === "prepared" ? b.mx+offset : b.mx;
    const bend = a.bottom+17+(edge === "settings:prepared" ? 11 : 0);
    let ps;
    if (same) {
      ps = [[a.right,a.my],[b.left,b.my]];
    } else if (edge === "solver:fit") {
      ps = [[a.mx+offset,a.bottom],[a.mx+offset,b.top]];
    } else if (edge === "solver:basis") {
      ps = [[a.mx+offset,a.bottom],[a.mx+offset,bend],[b.mx,bend],[b.mx,b.top]];
    } else if (edge === "model:diagnostics" || edge === "cross:diagnostics") {
      const wave = from === "model";
      const gutter = inset - (wave ? 15 : 4);
      const targetY = b.my+(wave ? -17 : 17);
      ps = [[a.left,a.my],[gutter,a.my],[gutter,targetY],[b.left,targetY]];
    } else if (edge === "model:web") {
      const gutter = end+11;
      ps = [[a.right,a.my],[gutter,a.my],[gutter,b.my],[b.right,b.my]];
    } else if (edge === "settings:bayes") {
      const gutter = end-6;
      ps = [[a.right,a.my],[gutter,a.my],[gutter,b.my],[b.right,b.my]];
    } else {
      const start = from === "diagnostics" ? a.mx+offset : a.mx;
      ps = [[start,a.bottom],[start,bend],[dest,bend],[dest,b.top]];
    }
    const colorNode = to === "diagnostics" || edge === "model:web" ? from : to;
    const color = route === "all" || focused || active
      ? token("--"+tone(nodeById.get(colorNode))) : token("--line");
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = focused ? 2 : 1.35;
    ctx.beginPath();
    ps.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.stroke();
    const [x,y] = ps.at(-1), [px,py] = ps.at(-2);
    const angle = Math.atan2(y-py,x-px);
    ctx.beginPath();
    ctx.moveTo(x,y);
    for (const side of [-1,1]) ctx.lineTo(x-7*Math.cos(angle+side*.5),y-7*Math.sin(angle+side*.5));
    ctx.closePath(); ctx.fill();
    if (showArrowLabels && (route === "all" || active || focused)) {
      labels.push({points:ps,text:TRANSFERS[edge],color,edge});
    }
  });
  drawArrowLabels(ctx,map,labels);
}

function drawArrowLabels(ctx,map,labels) {
  const obstacles = [...get("map").querySelectorAll(".node, .lane h3, .saved-files")]
    .map(node => node.getBoundingClientRect())
    .map(rect => [rect.left-map.left,rect.top-map.top,rect.right-map.left,rect.bottom-map.top]);
  const free = rect => rect[0] >= 0 && rect[1] >= 0 && rect[2] <= map.width && rect[3] <= map.height &&
    !obstacles.some(other => rect[0] < other[2] && rect[2] > other[0] &&
                            rect[1] < other[3] && rect[3] > other[1]);
  ctx.font = "11px " + token("--body");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const placed = [];
  for (const {points,text,color,edge} of labels) {
    const width = ctx.measureText(text).width + 9;
    const candidates = [];
    for (let i = 1; i < points.length; i++) {
      const [[x0,y0],[x1,y1]] = points.slice(i-1,i+1);
      if (y0 === y1 && x0 !== x1) {
        let centers = [.5,.3,.7].map(fraction => x0+(x1-x0)*fraction);
        if (edge === "model:diagnostics" && i === points.length-1) {
          centers = [x1-width/2-8,...centers];
        }
        const priority = Math.abs(x1-x0) >= width ? 0 : 2;
        centers.forEach(x => candidates.push([priority,x,y0-10],[priority+1,x,y0+10]));
      } else if (y0 !== y1) {
        const mid = (y0+y1)/2;
        for (const near of [mid,mid-8,mid+8]) {
          candidates.push([3,x0+width/2+7,near],[3,x0-width/2-7,near]);
        }
      }
    }
    candidates.sort((a,b) => a[0]-b[0]);
    const picked = candidates.find(([,x,y]) => free([x-width/2,y-7,x+width/2,y+7]));
    if (!picked) continue;
    const [,x,y] = picked;
    const bounds = [x-width/2,y-7,x+width/2,y+7];
    obstacles.push(bounds);
    ctx.fillStyle = token("--paper");
    ctx.fillRect(bounds[0],bounds[1],width,14);
    ctx.fillStyle = color;
    ctx.fillText(text,x,y);
    placed.push(edge);
  }
  get("connectors").dataset.labelCount = placed.length;
  get("connectors").dataset.labelEdges = placed.join(" ");
}

function drawExample(canvas,step) {
  if (step.chart) drawChart(canvas,WORKFLOW_CURVES[step.chart]);
  else drawSymbol(canvas,step.mini);
}

function redrawPlots() {
  buttons.forEach((button,id) => thumbnail(button.querySelector("canvas"),nodeById.get(id)));
  if (!selected || get("example-chart").hidden) return;
  drawExample(get("example-chart"),nodeById.get(selected));
  const colors = palette();
  get("example-legend").querySelectorAll(".swatch").forEach((stroke,i) => {
    stroke.style.setProperty("--series",colors[i % colors.length]);
  });
}

function openStep(id) {
  const step = nodeById.get(id);
  selected = id;
  buttons.forEach((button,key) => button.setAttribute("aria-expanded", String(id === key)));
  get("detail").hidden = false;
  get("detail-lane").textContent = laneTitles[step.lane];
  get("detail-title").textContent = step.name;
  get("detail-description").textContent = step.description;
  const interfaceBox = get("detail-interface");
  const addInterface = (title, value) => {
    const group = element("div");
    group.append(element("h3",title),element("p",value));
    interfaceBox.append(group);
  };
  interfaceBox.replaceChildren();
  addInterface("Inputs",step.input);
  addInterface("Outputs",step.output);
  if (step.equation) {
    addInterface("Equation",step.equation);
    interfaceBox.lastElementChild.classList.add("equation");
    if (step.mathML) {
      // Only authored markup from the local workflow catalogue reaches this slot.
      interfaceBox.lastElementChild.querySelector("p").innerHTML = step.mathML;
    }
  }
  const related = get("related");
  related.replaceChildren();
  related.parentNode.querySelector(".detail-note")?.remove();
  for (const [heading, links] of [
    ["Receives from", CONNECTIONS.filter(([,to]) => to === id).map(([from]) => from)],
    ["Feeds into", CONNECTIONS.filter(([from]) => from === id).map(([,to]) => to)],
  ]) {
    if (!links.length) continue;
    related.append(element("h3", heading));
    links.forEach(key => {
      const edge = heading === "Receives from" ? key+":"+id : id+":"+key;
      const button = element("button",nodeById.get(key).name);
      button.append(element("span",TRANSFERS[edge],"transfer"));
      button.addEventListener("click", () => openStep(key));
      related.append(button);
    });
  }
  if (step.note) {
    const [heading, description, href] = step.note;
    const note = element("aside",null,"detail-note");
    const link = element("a","Read the large-run guide");
    link.href = href;
    note.append(element("h3",heading),element("p",description),link);
    related.after(note);
  }
  get("example-title").textContent = step.example;
  get("example-caption").textContent = step.caption;
  const canvas = get("example-chart");
  canvas.hidden = step.chart === "paper";
  paperImage.hidden = !canvas.hidden;
  canvas.setAttribute("aria-label", step.example);
  const legend = get("example-legend");
  legend.replaceChildren();
  if (!canvas.hidden) {
    const chart = WORKFLOW_CURVES[step.chart];
    drawExample(canvas,step);
    const colors = palette();
    (chart?.series || []).forEach((s,i) => {
      const name = element("span");
      const stroke = element("i",null,"swatch");
      stroke.style.setProperty("--series", colors[i % colors.length]);
      name.append(stroke, document.createTextNode(s.name));
      legend.append(name);
    });
  }
  get("api").open = false;
  const list = element("ul");
  step.api.forEach(([signature, notes, href]) => {
    const li = element("li");
    const link = element("a");
    link.href = href;
    link.append(element("code",signature));
    li.append(link, document.createTextNode(" · " + notes));
    list.append(li);
  });
  get("api-content").replaceChildren(list);
  get("detail-title").focus({preventScroll:true});
  get("detail").scrollIntoView({block:"start",behavior:"instant"});
  drawConnections();
}

for (const step of WORKFLOW) {
  const button = element("button",null,"node");
  button.dataset.tone = tone(step);
  if (step.id === "model") button.classList.add("centerpiece");
  button.setAttribute("aria-expanded","false");
  button.setAttribute("aria-controls","detail");
  const mini = element("canvas",null,"mini");
  mini.width = 185; mini.height = 48;
  mini.setAttribute("aria-hidden","true");
  button.append(mini,element("span",step.name,"node-title"),element("span",step.brief,"node-description"));
  button.addEventListener("click",() => openStep(step.id));
  get(step.lane+"-steps").append(button);
  buttons.set(step.id,button);
}
for (const [lane,files] of Object.entries(SAVED_FILES)) {
  const shelf = get(lane+"-files");
  if (lane === "training") shelf.append(element("h4","Saved and reusable"));
  shelf.setAttribute("aria-label","Saved and reusable");
  for (const [name,note,href] of files) {
    const item = element("details",null,"saved-file");
    const link = element("a","Open instructions");
    link.href = href;
    item.append(element("summary",name),element("p",note),link);
    shelf.append(item);
  }
}
get("close-detail").addEventListener("click",() => {
  if (selected) {
    const button = buttons.get(selected);
    button.setAttribute("aria-expanded","false");
    button.focus();
  }
  selected = null;
  get("detail").hidden = true;
  drawConnections();
});
document.querySelectorAll("[data-route]").forEach(button => {
  button.addEventListener("click",() => setRoute(button.dataset.route));
});
const labelButton = get("arrow-labels");
try { showArrowLabels = localStorage.getItem("scattering-lrom-arrow-labels") !== "off"; } catch (_) {}
labelButton.setAttribute("aria-pressed",String(showArrowLabels));
labelButton.addEventListener("click",() => {
  showArrowLabels = !showArrowLabels;
  labelButton.setAttribute("aria-pressed",String(showArrowLabels));
  try { localStorage.setItem("scattering-lrom-arrow-labels",showArrowLabels ? "on" : "off"); } catch (_) {}
  drawConnections();
});
function setTheme(index) {
  const [key,label] = themes[index];
  diagram.dataset.theme = key;
  const button = get("theme-switch");
  button.textContent = "Theme · " + label;
  button.setAttribute("aria-label", "Theme: " + label + ". Switch to " + themes[(index+1)%themes.length][1]);
  try { localStorage.setItem("scattering-lrom-theme",key); } catch (_) {}
  redrawPlots();
  drawConnections();
}
let theme = 0;
try {
  theme = Math.max(0,themes.findIndex(([key]) => key === localStorage.getItem("scattering-lrom-theme")));
} catch (_) {}
get("theme-switch").addEventListener("click",() => {
  theme = (theme+1)%themes.length;
  setTheme(theme);
});
new ResizeObserver(() => {
  redrawPlots();
  drawConnections();
}).observe(get("map"));
setTheme(theme);
