"use strict";

window.LROMChain = (() => {
  const byId = id => document.getElementById("cal-chain-" + id);
  const [layer, trace, play, advance, reset, width, axis, status] =
    ["layer", "trace", "play", "step", "reset", "width", "axis", "status"].map(byId);
  const ns = "http://www.w3.org/2000/svg";
  const speed = byId("speed");
  let grid, density, size, current, iteration, accepted, history, proposal, timer;
  let seed;

  function draw(parent, name, attrs, text) {
    const element = document.createElementNS(ns, name);
    Object.entries(attrs).forEach(([key, value]) => element.setAttribute(key, value));
    if (text) element.textContent = text;
    parent.append(element);
  }
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed + .5) / 4294967296;
  }
  const showX = value => 66 + 286 * (value + .08) / .16;
  const showY = value => 230 - 210 * (value + .08) / .16;

  function paint() {
    layer.replaceChildren();
    trace.replaceChildren();
    if (!grid) return;
    const recent = history.slice(-140);
    draw(layer, "polyline", {points: recent.map(index => {
      const {x, y} = grid[index];
      return `${showX(x)},${showY(y)}`;
    }).join(" "), fill: "none", stroke: "#95dbfd", "stroke-width": 1.5, opacity: .68});
    const {x, y} = grid[current];
    draw(layer, "circle", {cx: showX(x), cy: showY(y), r: 4.8, fill: "#cbf2ff", stroke: "#0d1731", "stroke-width": 1.2});
    if (proposal !== null) {
      const candidate = grid[proposal];
      draw(layer, "line", {x1: showX(x), y1: showY(y), x2: showX(candidate.x), y2: showY(candidate.y),
        stroke: "#ffa470", "stroke-width": 1.6, "stroke-dasharray": "3 4"});
      draw(layer, "circle", {cx: showX(candidate.x), cy: showY(candidate.y), r: 4.2, fill: "#ffa470"});
    }
    for (const [value, label] of [[.08, "+8%"], [0, "0%"], [-.08, "−8%"]]) {
      const y = 55 - 45 * value / .08;
      draw(trace, "line", {x1: 43, y1: y, x2: 524, y2: y, stroke: "#40516d"});
      draw(trace, "text", {x: 34, y: y + 4, "text-anchor": "end", "font-size": 12}, label);
    }
    draw(trace, "polyline", {points: recent.map((index, step) =>
      `${43 + step * 481 / Math.max(1, recent.length - 1)},${55 - 45 * grid[index][axis.value] / .08}`).join(" "),
      fill: "none", stroke: "#95dbfd", "stroke-width": 1.8});
    status.textContent = iteration ? `Step ${iteration} · ${accepted} accepted (${Math.round(100 * accepted / iteration)}%)`
      : "Chain starts at the reference KD strengths.";
  }
  function step() {
    if (!grid) return;
    const scale = Number(width.value);
    const radius = scale * Math.sqrt(-2 * Math.log(random()));
    const angle = 2 * Math.PI * random();
    const x = current % size + Math.round(radius * Math.cos(angle));
    const y = Math.floor(current / size) + Math.round(radius * Math.sin(angle));
    proposal = null;
    if (x >= 0 && x < size && y >= 0 && y < size) {
      const index = y * size + x;
      if (random() * density[current] < density[index]) {
        current = index;
        accepted++;
      } else proposal = index;
    }
    iteration++;
    history.push(current);
    if (history.length > 140) history.shift();
    paint();
  }
  function stop() {
    clearInterval(timer);
    timer = undefined;
    play.textContent = "Play chain";
  }
  function start() {
    clearInterval(timer);
    play.textContent = "Pause chain";
    timer = setInterval(step, Number(speed.value));
  }
  function restart() {
    stop();
    seed = 17831;
    current = Math.floor(grid.length / 2);
    iteration = 0;
    accepted = 0;
    proposal = null;
    history = [current];
    paint();
  }
  function clear() {
    stop();
    grid = null;
    play.disabled = advance.disabled = reset.disabled = true;
    status.textContent = "Run a calibration to set the sampling target.";
    paint();
  }
  function setTarget(points, weights, gridSize) {
    grid = points;
    density = weights;
    size = gridSize;
    play.disabled = advance.disabled = reset.disabled = false;
    restart();
  }
  play.addEventListener("click", () => {
    if (timer) stop();
    else start();
  });
  speed.addEventListener("change", () => { if (timer) start(); });
  advance.addEventListener("click", () => { stop(); step(); });
  reset.addEventListener("click", restart);
  axis.addEventListener("change", paint);
  clear();
  return {clear, setTarget};
})();
