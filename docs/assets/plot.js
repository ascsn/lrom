'use strict';

window.CompanionPlot = (() => {
  const namespace = 'http://www.w3.org/2000/svg';

  function node(parent, tag, attributes = {}, text) {
    const element = document.createElementNS(namespace, tag);
    Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
    if (text !== undefined) element.textContent = text;
    parent.append(element);
    return element;
  }

  function tickLabels(domain, count = 5) {
    return Array.from({length: count}, (_, index) => {
      const value = domain[0] + index * (domain[1] - domain[0]) / (count - 1);
      return [value, Number(value.toPrecision(3)).toString()];
    });
  }

  function draw(svg, options) {
    const {x, y, xLabel, yLabel, xTicks = tickLabels(x), yTicks = tickLabels(y),
      series = [], bands = [], zones = [], guides = [], dots = [], onPoint, compact = false} = options;
    const [,, width, height] = svg.getAttribute('viewBox').split(' ').map(Number);
    const box = {left: 64, right: width - 18, top: 14, bottom: height - 51};
    const sx = value => box.left + (value - x[0]) / (x[1] - x[0]) * (box.right - box.left);
    const sy = value => box.bottom - (value - y[0]) / (y[1] - y[0]) * (box.bottom - box.top);
    svg.replaceChildren();
    for (const [from, to] of zones) {
      node(svg, 'rect', {x: sx(from), y: box.top, width: sx(to) - sx(from), height: box.bottom - box.top, fill: '#202c42'});
    }
    for (const [value, label] of yTicks) {
      node(svg, 'line', {x1: box.left, x2: box.right, y1: sy(value), y2: sy(value), class: 'gridline'});
      node(svg, 'text', {x: box.left - 8, y: sy(value) + 4, 'text-anchor': 'end'}, label);
    }
    for (const [value, label] of xTicks) {
      node(svg, 'text', {x: sx(value), y: box.bottom + 17, 'text-anchor': 'middle'}, label);
    }
    node(svg, 'path', {d: `M${box.left} ${box.top}V${box.bottom}H${box.right}`, fill: 'none', class: 'axis'});
    const centerY = (box.top + box.bottom) / 2;
    node(svg, 'text', {x: (box.left + box.right) / 2, y: height - 9, 'text-anchor': 'middle'}, xLabel);
    node(svg, 'text', {x: 15, y: centerY, 'text-anchor': 'middle', transform: `rotate(-90 15 ${centerY})`}, yLabel);
    const clipId = 'clip-' + svg.id;
    const defs = node(svg, 'defs');
    const clip = node(defs, 'clipPath', {id: clipId});
    node(clip, 'rect', {x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top});
    const content = node(svg, 'g', {'clip-path': `url(#${clipId})`});
    for (const band of bands) {
      const edge = points => points.map(([xValue, yValue]) => sx(xValue).toFixed(2) + ',' + sy(yValue).toFixed(2));
      node(content, 'polygon', {points: [...edge(band.lower), ...edge(band.upper).reverse()].join(' '),
        fill: band.color, opacity: band.opacity ?? .16});
    }
    for (const line of guides) {
      const horizontal = line.axis === 'y';
      node(content, 'line', {
        x1: horizontal ? box.left : sx(line.value), x2: horizontal ? box.right : sx(line.value),
        y1: horizontal ? sy(line.value) : box.top, y2: horizontal ? sy(line.value) : box.bottom,
        stroke: line.color || '#738f97', 'stroke-dasharray': '4 5',
      });
    }
    for (const line of series) {
      let connected = false;
      let path = '';
      for (const [xValue, yValue] of line.points) {
        if (!Number.isFinite(yValue)) {
          connected = false;
          continue;
        }
        path += (connected ? 'L' : 'M') + sx(xValue).toFixed(2) + ',' + sy(yValue).toFixed(2);
        connected = true;
      }
      node(content, 'path', {d: path, class: 'plot-line', stroke: line.color,
        'stroke-dasharray': line.dash || '', opacity: line.opacity ?? 1, ...(line.width ? {style: 'stroke-width:' + line.width} : {})});
    }
    for (const point of dots) {
      const xPos = sx(point.x), yPos = sy(point.y);
      if (Number.isFinite(point.yLow) && Number.isFinite(point.yHigh)) {
        node(content, 'line', {x1: xPos, x2: xPos, y1: sy(point.yLow), y2: sy(point.yHigh),
          stroke: point.color, opacity: .55});
      }
      let marker;
      if (point.shape === 'triangle') {
        marker = node(content, 'path', {d: `M${xPos},${yPos - 4}l4,7h-8z`});
      } else if (point.shape === 'diamond' || point.shape === 'square') {
        marker = node(content, 'rect', {x: xPos - 3, y: yPos - 3, width: 6, height: 6});
        if (point.shape === 'diamond') marker.setAttribute('transform', `rotate(45 ${xPos} ${yPos})`);
      } else {
        marker = node(content, 'circle', {cx: xPos, cy: yPos, r: point.size || (compact ? 3 : 4)});
      }
      marker.setAttribute('fill', point.open ? '#141a2a' : point.color);
      marker.setAttribute('stroke', point.color);
      marker.setAttribute('opacity', point.opacity ?? 1);
      if (point.label) node(marker, 'title', {}, point.label);
      if (onPoint && point.label) {
        marker.style.cursor = 'pointer';
        marker.addEventListener('click', () => onPoint(point));
      }
    }
  }

  return {draw};
})();

