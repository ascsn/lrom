/* Flat, schematic scattering symbol. No dependencies or automatic playback. */
(function(root){
  'use strict';
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const num=n=>Number(n.toFixed(3));
  // A compact two-dimensional hexagonal cluster, deliberately symbolic.
  const points=[];
  for(let row=-2;row<=2;row++)for(let col=-2;col<=2;col++){
    if(Math.max(Math.abs(row),Math.abs(col),Math.abs(row+col))<=2)
      points.push(Object.freeze({x:col+row/2,y:row*Math.sqrt(3)/2,blue:(col-row+6)%2===0}));
  }
  const colors={blue:'var(--ct-cat4, #6481fa)',orange:'var(--ct-cat3, #f29a50)',beam:'var(--ct-cat2, #55b9d8)',ink:'var(--ct-ink, #e8edf6)',muted:'var(--ct-faint, #8591aa)'};
  function cluster(cx,cy,spacing=31,radius=14){
    return points.map(p=>`<circle cx="${num(cx+p.x*spacing)}" cy="${num(cy+p.y*spacing)}" r="${radius}" fill="${p.blue?colors.blue:colors.orange}"/>`).join('');
  }
  function arrow(x,y,x2,y2){
    const a=Math.atan2(y2-y,x2-x),length=15,c=Math.cos(a),s=Math.sin(a);
    const tip=`${x2},${y2} ${num(x2-length*c-7*s)},${num(y2-length*s+7*c)} ${num(x2-length*c+7*s)},${num(y2-length*s-7*c)}`;
    return `<path d="M${x},${y}L${num(x2-10*c)},${num(y2-10*s)}" fill="none" stroke="${colors.beam}" stroke-width="3.2" stroke-linecap="round"/><polygon points="${tip}" fill="${colors.beam}"/>`;
  }
  function render(options={}){
    const coreOnly=options.coreOnly===true;
    if(coreOnly)return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="160" height="160" role="img" aria-label="Schematic nucleus">${cluster(80,80)}</svg>`;
    const label=options.nucleusLabel??'⁴⁰Ca + n',angle=options.angleLabel??'θ';
    const a=-Math.PI/6,arcX=num(355+163*Math.cos(a)),arcY=num(214+163*Math.sin(a));
    const words=options.labels===false?'':`<text x="355" y="91" text-anchor="middle" fill="${colors.ink}" font-family="Arial,Helvetica,sans-serif" font-size="43" font-weight="600">${esc(label)}</text><text x="548" y="170" text-anchor="middle" fill="${colors.ink}" font-family="Cambria Math,Georgia,serif" font-size="40" font-style="italic">${esc(angle)}</text>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 670 380" width="670" height="380" role="img" aria-label="${esc(label)} scattering schematic"><title>${esc(label)} scattering schematic</title><desc>Flat symbolic nucleus with incoming neutron, outgoing direction, and scattering angle. Colored discs are illustrative, not a count of nucleons.</desc>${words}<circle cx="140" cy="214" r="12" fill="${colors.beam}"/>${arrow(155,214,263,214)}${cluster(355,214)}<path d="M446,214H541" fill="none" stroke="${colors.muted}" stroke-width="1.8" stroke-dasharray="9 9"/><path d="M518,214A163,163 0 0 0 ${arcX},${arcY}" fill="none" stroke="${colors.muted}" stroke-width="1.7"/>${arrow(436,167.235,568,91.025)}</svg>`;
  }
  // Geometry-only adapter: keep the existing deck labels and reveal groups.
  // Register nucleus.js in lib/index.js before lib/revision.js when integrating.
  function mountChalkTalk(S,options={}){
    const x=options.x??1650,y=options.y??290,spacing=options.spacing??31,radius=options.radius??14;
    const g=S.g({});
    points.forEach(p=>S.add('circle',{cx:x+p.x*spacing,cy:y+p.y*spacing,r:radius,role:'dot',cls:p.blue?'ct-cat4':'ct-cat3',style:{fill:'currentColor',stroke:'none'}},g));
    return g;
  }
  root.NucleusAlternative=Object.freeze({version:'1.0.0',points:Object.freeze(points),render,mountChalkTalk});
})(globalThis);
