(function(){'use strict';
var H=CT.lib('science'),R=CT.lib('revision');
function l(S,k,x,y,w,cls,size){return H.label(S,k,x,y,w,cls,size);}
function p(S,pts,cls,role,parent){return S.add('path',{d:CT.line(pts),role:role||'series',cls:cls||'',style:{translate:'0px 0px'}},parent);}
function arrow(S,a,b,cls){return H.arrow(S,a[0],a[1],b[0],b[1],cls);}
function setArrow(g,a,b){var ang=Math.atan2(b[1]-a[1],b[0]-a[0]),n=16;
 g.children[0].setAttribute('d',CT.line([a,[b[0]-n*.72*Math.cos(ang),b[1]-n*.72*Math.sin(ang)]]));g.children[1].setAttribute('d',CT.line([[b[0]-n*Math.cos(ang-.5),b[1]-n*Math.sin(ang-.5)],b,[b[0]-n*Math.cos(ang+.5),b[1]-n*Math.sin(ang+.5)]])+'Z');}
function dots(S,x,y){var g=S.g({});[0,10,20].forEach(function(d){S.add('circle',{cx:x,cy:y+d,r:2,role:'dot',cls:'ct-cat4'},g);});return g;}
function pathBuild(S,learned){
 R.pathwaysBuild(S,learned);var E=S.el,D=S.D.teaching;CT.show([E.context,E.full,E.reduced,E.output],0);
 E.nucleus=E.context.slice(5);E.head=l(S,'context',70,145,400,'ct-muted','label');E.ham=l(S,'hamiltonian_tex',480,145,220,'ct-muted','small');
 E.optical=l(S,'optical',70,195,640,'ct-muted','label');E.eq=[l(S,'radial_tex',70,255,810,'','label'),l(S,'potential_tex',70,450,810,'','label')];
 E.inputs=[l(S,'parameters',70,635,590),l(S,'parameters_tex',70,565,640,'','label')];
 var arc=Array.from({length:25},function(_,i){var a=-.56*i/24;return[1650+120*Math.cos(a),290+120*Math.sin(a)];});
 E.theta=[p(S,[[1725,290],[1780,290]],'ct-cat5','ref'),p(S,arc,'','axis'),l(S,'angle_tex',1800,230,70,'','label')];
 E.paramArrows=[arrow(S,[180,503],[420,560],'ct-cat2')];
 E.source=[470,600];E.target=[1305,505];E.goal=arrow(S,E.source,E.target,'ct-cat2');E.goal.children[0].style.strokeWidth='5px';
 E.crossAxis=p(S,[[1530,505],[1530,755],[1870,755]],'','axis');E.crossAxis.style.stroke='var(--ct-ink)';
 var xs=Array.from({length:100},function(_,i){var q=i/99;return[1530+q*340,735-165*Math.exp(-q*2)*(1+.28*Math.cos(q*28))];});
 E.crossCurve=p(S,xs,'ct-cat4');E.crossCurve.style.strokeWidth='4px';
 E.crossLabels=[l(S,'observable_tex',1330,440,220,'ct-cat4','title'),l(S,'theta',1560,775,320,'','small'),l(S,'observable',1530,835,350,'ct-muted','label')];
 E.crossLabels[0].style.fontSize='56px';E.reducedCurve=p(S,xs,'ct-cat3');E.reducedCurve.style.strokeDasharray='12 11';E.reducedCurve.style.strokeWidth='3px';
 E.box=S.g({transform:'translate(1080,575) scale(.05) translate(-1080,-575)'});
 S.add('path',{d:CT.line([[960,460],[1000,425],[1230,425],[1190,460]])+'Z',role:'shape',style:{fill:'var(--ct-object)',stroke:'var(--ct-faint)',strokeWidth:'2px'}},E.box);
 S.add('path',{d:CT.line([[1190,460],[1230,425],[1230,675],[1190,710]])+'Z',role:'shape',style:{fill:'var(--ct-grid)',stroke:'var(--ct-faint)',strokeWidth:'2px'}},E.box);
 S.add('rect',{x:960,y:460,width:230,height:250,rx:4,role:'shape',style:{fill:'var(--ct-letterbox)',stroke:'var(--ct-ink)',strokeWidth:'2px'}},E.box);
 E.box.setAttribute('transform','translate(-190,0)');E.boxText=l(S,'blackbox',785,530,210,'','label');E.boxText.style.textAlign='center';E.boxText.style.fontSize='54px';E.boxText=[E.boxText,l(S,'fom_name',785,610,210,'','small')];E.boxText[1].style.textAlign='center';E.boxText[1].style.fontSize='24px';E.boxLinks=[arrow(S,E.source,[755,575],'ct-cat2'),arrow(S,[1040,535],E.target,'ct-cat2')];
 E.full3=[l(S,'full',900,175,560,'ct-cat4'),l(S,'many_tex',900,225,620,'ct-cat4','label')];
 var ys=[330,410,700,780],targets=[[1315,460],[1315,495],[1315,530],[1315,565]];
 ys.forEach(function(y,i){E.full3.push(arrow(S,E.source,[1000,y],'ct-cat4'),arrow(S,[1040,y],targets[i],'ct-cat4'));var g=S.g({});[8,4,0].forEach(function(d){S.add('rect',{x:1000+d,y:y-18-d,width:40,height:34,role:'shape',style:{fill:'var(--ct-cat4)',stroke:'var(--ct-object)',strokeWidth:'2px'}},g);});E.full3.push(g);});
 var sx=CT.scale(d3.extent(D.r),[895,1135]),sy=CT.scale(d3.extent(D.wave[40]),[610,520]);
 E.wave=p(S,D.r.map(function(r,j){return[sx(r),sy(D.wave[40][j])];}),'ct-cat1');E.wave.setAttribute('data-ct-data','teaching.wave');
 E.waveLabel=l(S,'wave_tex',765,535,150,'ct-cat1','label');E.samples=[];
 for(var j=0;j<D.r.length;j+=8)E.samples.push(S.add('circle',{cx:sx(D.r[j]),cy:sy(D.wave[40][j]),r:4,role:'dot',cls:'ct-cat1',data:'teaching.wave',style:{stroke:'var(--ct-letterbox)',strokeWidth:'1.5px'}}));
 E.full3.push(E.wave,E.waveLabel,E.samples,dots(S,1020,450),dots(S,1020,635));
 E.reduced3=[l(S,'reduced',900,965,700,'ct-cat3'),l(S,'few_tex',900,1010,700,'ct-cat3','label'),l(S,'reduced_observable_tex',1330,675,220,'ct-cat3','title')];
 [850,890,930].forEach(function(y,i){E.reduced3.push(arrow(S,E.source,[1006,y],'ct-cat3'),arrow(S,[1034,y],[1315,710+12*i],'ct-cat3'),S.add('rect',{x:1006,y:y-14,width:28,height:28,role:'shape',style:{fill:'var(--ct-cat3)'}}));});
 E.reduced3[2].style.fontSize='56px';
 E.speed=[l(S,'speed',70,740,720,'','label'),l(S,'speed_tex',210,815,400,'','title')];E.alpha=l(S,'alpha_tex',415,565,90,'ct-cat2','label');E.speed[1].querySelector('[data-ct-part=smalln]').style.color='var(--ct-cat3)';E.speed[1].querySelector('[data-ct-part=bigN]').style.color='var(--ct-cat4)';CT.show([E.speed,E.alpha],0);E.context3=[E.head,E.ham,E.optical,E.eq,E.nucleus,E.theta];E.observable3=[E.inputs,E.crossAxis,E.crossCurve,E.crossLabels];
 CT.show([E.context3,E.observable3,E.paramArrows,E.goal,E.box,E.boxText,E.boxLinks,E.full3,E.reduced3,E.reducedCurve],0);
}
function pathFrame(S,k,t){if(k>0&&t===0)return;var E=S.el,u=CT.seg(t,0,.65);
 if(k===0){R.reveal(E.eq,CT.seg(t,0,.45));R.reveal([E.head,E.ham,E.optical],CT.seg(t,.35,.65));R.reveal([E.nucleus,E.theta],CT.seg(t,.55,1));return;}
 if(k===1){
  var a=CT.seg(t,0,.18);CT.show(E.paramArrows,1-CT.seg(t,.27,.35));R.draw(E.paramArrows[0].children[0],a);CT.show(E.paramArrows[0].children[1],CT.seg(t,.14,.18));
  R.reveal(E.inputs,CT.seg(t,.18,.34));CT.show(E.goal,CT.seg(t,.35,.38));R.draw(E.goal.children[0],CT.seg(t,.35,.58));CT.show(E.goal.children[1],CT.seg(t,.55,.58));
  R.reveal(E.crossLabels[0],CT.seg(t,.58,.68));R.reveal([E.crossAxis,E.crossLabels.slice(1)],CT.seg(t,.68,.78));R.draw(E.crossCurve,CT.seg(t,.8,1));
  CT.show(E.context3,CT.lerp(1,.28,CT.seg(t,.35,.58)));return;}
 if(k===2){CT.show(E.goal,1-u);CT.show(E.boxLinks,u);setArrow(E.boxLinks[0],E.source,[CT.lerp(E.target[0],755,u),CT.lerp(E.target[1],575,u)]);setArrow(E.boxLinks[1],[CT.lerp(E.source[0],1040,u),CT.lerp(E.source[1],535,u)],E.target);
  CT.show(E.box,u);var scale=CT.lerp(.05,1,u);E.box.setAttribute('transform','translate(-190,0) translate(1080,575) scale('+scale+') translate(-1080,-575)');R.reveal(E.boxText,CT.seg(t,.65,1));return;}
 if(k===3){CT.show([E.box,E.boxText,E.boxLinks],1-u);CT.show(E.context3,CT.lerp(.28,1,u));CT.show([E.crossAxis,E.crossCurve,E.crossLabels.slice(1)],CT.lerp(.5,1,u));E.full3.forEach(function(e,i){R.reveal(e,CT.seg(t,.25+i*.012,.65+i*.012));});return;}
 if(k===5){CT.show([E.context3,E.crossAxis,E.crossCurve,E.crossLabels.slice(1),E.full3.slice(2),E.reduced3.slice(3),E.reducedCurve],CT.lerp(1,.15,u));CT.show(E.inputs[1],1-u);CT.show([E.inputs[0],E.alpha,E.full3.slice(0,2),E.reduced3.slice(0,3),E.crossLabels[0]],1);R.reveal(E.speed,CT.seg(t,.4,1));return;}E.reduced3.forEach(function(e,i){R.reveal(e,CT.seg(t,i*.015,.6+i*.015));});CT.show(E.reducedCurve,CT.seg(t,.55,.85));R.draw(E.reducedCurve,CT.seg(t,.55,1));
}
function color(u){return 'color-mix(in srgb, var(--ct-cat4) '+(100*(1-u))+'%, var(--ct-cat1) '+(100*u)+'%)';}
function tint(e,c){e.style.stroke=c;e.style.fill=e.tagName.toLowerCase()==='circle'?c:'none';}
function tintArrow(g,c){g.children[0].style.stroke=c;g.children[1].style.stroke=c;g.children[1].style.fill=c;}
function rbmBuild(S){var B=S.el.rbm3={},D=S.D.teaching;B.D=D;
 B.eq=l(S,'schrodinger_tex',95,145,1730,'','label');B.tag=l(S,'tag',95,930,1700,'ct-muted','small');
 B.pTitle=l(S,'potential',100,255,640);B.wTitle=l(S,'wave',100,595,400);B.fTitles=[l(S,'potential_family',100,255,650),l(S,'wave_family',100,595,650)];
 B.pFormula=l(S,'potential_tex',100,305,650,'','small');B.rlabel=l(S,'radius',585,875,235,'ct-muted','small');
 B.px=CT.scale(d3.extent(D.r),[110,750]);B.py=CT.scale([D.potential[80][0]*1.08,0],[550,380]);
 B.wx=CT.scale(d3.extent(D.r),[110,750]);B.wy=CT.scale(d3.extent(D.wave.flat()),[850,650]);
 B.axes=[p(S,[[110,375],[110,555]],'','axis'),p(S,[[110,380],[750,380]],'','axis'),p(S,[[110,650],[110,855],[750,855]],'','axis')];
 B.pCurves=[];B.wCurves=[];B.arrows=[];B.tips=[];B.manifold=[];
 B.proj=function(v,flat){return[1400+v[0]*250-v[1]*120,580-v[0]*65+v[1]*105-(flat?0:v[2]*85)];};
 B.origin=[1140,830];B.center=[1400,580];B.gAxes=[arrow(S,B.origin,[1810,830],'ct-cat5'),arrow(S,B.origin,[1140,355],'ct-cat5'),arrow(S,B.origin,[1030,910],'ct-cat5')];
 function curve(field,k,x,y){var e=p(S,D.r.map(function(r,j){return[x(r),y(D[field][k][j])];}),'', 'series');e.setAttribute('data-ct-data','teaching.'+field);return e;}
 B.singleP=curve('potential',40,B.px,B.py);tint(B.singleP,'var(--ct-neg)');B.singleW=curve('wave',40,B.wx,B.wy);tint(B.singleW,'var(--ct-cat1)');
 B.singleArrow=arrow(S,B.origin,B.proj(D.geom[40]),'ct-cat1');B.singleTip=S.add('circle',{cx:B.proj(D.geom[40])[0],cy:B.proj(D.geom[40])[1],r:7,role:'dot',cls:'ct-cat1'});
 D.train_idx.forEach(function(k){var c=color(k/(D.depth.length-1)),a=curve('potential',k,B.px,B.py),b=curve('wave',k,B.wx,B.wy),tip=B.proj(D.geom[k]),ar=arrow(S,B.origin,tip);tint(a,c);tint(b,c);tintArrow(ar,c);B.pCurves.push(a);B.wCurves.push(b);B.arrows.push(ar);B.tips.push(S.add('circle',{cx:tip[0],cy:tip[1],r:7,role:'dot',data:'teaching.geom',style:{fill:c,stroke:'var(--ct-letterbox)',strokeWidth:'1px'}}));});
 for(var i=0;i<D.geom.length-1;i++){var e=p(S,[B.proj(D.geom[i]),B.proj(D.geom[i+1])],'','series');tint(e,color(i/(D.depth.length-1)));e.style.strokeWidth='5px';e.setAttribute('data-ct-data','teaching.geom');B.manifold.push(e);}
 B.samples=[];for(var j=0;j<D.r.length;j+=8)B.samples.push(S.add('circle',{cx:B.wx(D.r[j]),cy:B.wy(D.wave[40][j]),r:5,role:'dot',cls:'ct-cat1',data:'teaching.wave',style:{stroke:'var(--ct-letterbox)',strokeWidth:'2px'}}));
 B.waveLabel=l(S,'wave_tex',570,605,220,'ct-cat1','label');
 B.vector=l(S,'vector_tex',820,640,260,'ct-cat1','label');B.sampleArrow=arrow(S,[705,745],[810,745],'ct-cat1');B.sampleArrow.children[0].style.strokeWidth='5px';B.long=l(S,'long',1250,890,590,'ct-muted','label');B.space=l(S,'function_space',1110,255,750,'ct-muted','label');
 B.manLabel=l(S,'manifold',1390,340,450,'ct-cat1');B.planeLabel=l(S,'plane',1530,765,330,'ct-cat2');
 var corners=[[-1.1,-1,0],[1.1,-1,0],[1.1,1,0],[-1.1,1,0]].map(function(v){return B.proj(v,true);});
 B.plane=S.add('path',{d:CT.line(corners)+'Z',role:'band',cls:'ct-cat2'});S.svg.insertBefore(B.plane,S.svg.firstChild.nextSibling);
 B.border=S.add('path',{d:CT.line(corners.concat([corners[0]])),role:'axis',style:{stroke:'var(--ct-ink)',strokeWidth:'2.5px',fill:'none'}});S.svg.insertBefore(B.border,B.plane.nextSibling);
 B.refDot=S.add('circle',{cx:1400,cy:580,r:8,role:'dot',cls:'ct-cat5'});B.refLegend=S.add('circle',{cx:1220,cy:907,r:6,role:'dot',cls:'ct-cat5'});B.refLabel=l(S,'ref',1250,890,580,'ct-muted','label');
 var origin=B.proj([-1.1,1,0],true);
 B.directions=[arrow(S,origin,B.proj([-.25,1,0],true),'ct-cat2'),arrow(S,origin,B.proj([-1.1,.15,0],true),'ct-cat3'),l(S,'phi1_tex',1100,745,110,'ct-cat2','label'),l(S,'phi2_tex',1010,620,140,'ct-cat3','label')];
 B.formula=l(S,'reconstruction_tex',1000,490,880,'','label');B.formula.style.fontSize='32px';B.terms=[B.formula];B.termSpans=['lhs','central','first','second'].map(function(k,j){var e=B.formula.querySelector('[data-ct-part='+k+']');e.style.color=j?'var(--ct-cat'+[0,6,2,3][j]+')':'var(--ct-ink)';CT.show(e,0);return e;});B.ham=l(S,'hamiltonian_tex',95,145,850,'','label');B.ham.style.fontSize='32px';CT.show([B.ham,B.terms],0);B.pca=l(S,'pca',100,910,620,'ct-muted','small');B.bases=[];B.components=[];
 [D.ref,D.basis[0],D.basis[1]].forEach(function(row,j){var sx=CT.scale(d3.extent(D.r),[110,750]),sy=CT.scale(d3.extent(row),[340+j*240,200+j*240]);var e=p(S,D.r.map(function(r,i){return[sx(r),sy(row[i])];}),'ct-cat'+(j===0?6:j+1),'series');e.setAttribute('data-ct-data',j===0?'teaching.ref':'teaching.basis');B.components.push(e);B.bases.push(e,l(S,j===0?'central_tex':'basis'+j+'_tex',110,355+j*240,600,'ct-cat'+(j===0?6:j+1),'label'));});
 B.combine=[arrow(S,[770,270],[980,500],'ct-cat6'),arrow(S,[770,510],[980,520],'ct-cat2'),arrow(S,[770,750],[980,540],'ct-cat3')];B.crossings=[];D.geom.forEach(function(v,i){if(!i||v[2]*D.geom[i-1][2]>=0)return;var old=D.geom[i-1],q=old[2]/(old[2]-v[2]),v0=old.map(function(x,j){return CT.lerp(x,v[j],q);});
 var hole=Array.from({length:49},function(_,j){var a=j*Math.PI/24;return B.proj([v0[0]+.055*Math.cos(a),v0[1]+.055*Math.sin(a),0],true);});B.plane.setAttribute('d',B.plane.getAttribute('d')+CT.line(hole)+'Z');B.plane.setAttribute('fill-rule','evenodd');
 // Plane-aligned rim split around the manifold, with the far half behind the curve.
 [0,1].forEach(function(half){var ring=Array.from({length:25},function(_,j){var a=(half+j/24)*Math.PI;return B.proj([v0[0]+.055*Math.cos(a),v0[1]+.055*Math.sin(a),0],true);});var e=S.add('path',{d:CT.line(ring),role:'axis',style:{fill:'none',stroke:'var(--ct-ink)',strokeWidth:'2.5px'}});if(half===1)S.svg.insertBefore(e,B.manifold[0]);B.crossings.push(e);});});
 var defs=S.svg.querySelector('defs'),id=S.uid('depth-gradient'),grad=S.add('linearGradient',{id:id,x1:'0%',y1:'100%',x2:'0%',y2:'0%'},defs);S.add('stop',{offset:'0%',style:{stopColor:'var(--ct-cat4)'}},grad);S.add('stop',{offset:'100%',style:{stopColor:'var(--ct-cat1)'}},grad);
 B.bar=S.add('rect',{x:825,y:385,width:20,height:160,rx:3,role:'shape',style:{fill:'url(#'+id+')',stroke:'var(--ct-ink)',strokeWidth:'1px'}});
 B.barWords=[l(S,'depth_tex',800,305,275,'ct-cat2','label'),l(S,'depth_max',865,365,175,'','small'),l(S,'depth_min',865,525,175,'','small'),l(S,'depth_mid',865,445,175,'','small')];
 B.cursor=arrow(S,[785,465],[815,465],'ct-cat1');B.liveP=curve('potential',0,B.px,B.py);B.liveW=curve('wave',0,B.wx,B.wy);B.liveArrow=arrow(S,B.origin,B.proj(D.geom[0]));
 B.emulated=l(S,'emulated',1000,405,820,'','label');B.coordLabel=l(S,'coordinates',1270,690,540,'ct-cat2','label');B.coordArrows=[arrow(S,[1430,560],[1430,675],'ct-cat2'),arrow(S,[1635,560],[1550,675],'ct-cat3')];B.galerkinItems=[l(S,'residual_tex',1030,600,850,'','label'),l(S,'projection_tex',1030,715,430,'ct-cat7','label'),l(S,'galerkin',1030,915,820,'','small')];B.projArrow=arrow(S,[1460,775],[1430,775],'ct-cat7');B.projArrow.children[0].setAttribute('d','M1450,170 H1800 Q1840,170 1840,210 V735 Q1840,775 1800,775 H1442');B.projLabel=l(S,'projection_label',1480,710,350,'ct-cat7','label');B.projBox=S.add('rect',{x:1000,y:690,width:410,height:180,rx:22,ry:22,role:'shape',style:{fill:'none',stroke:'var(--ct-neg)',strokeOpacity:'.7',strokeWidth:'4px'}});CT.show(B.projBox,0);B.bridge=l(S,'challenge',1030,980,750,'ct-cat3','small');B.all=[B.projBox,B.projArrow,B.projLabel,B.ham,B.emulated,B.coordLabel,B.coordArrows,B.galerkinItems,B.bridge,B.sampleArrow,B.eq,B.tag,B.pTitle,B.wTitle,B.fTitles,B.pFormula,B.rlabel,B.axes,B.pCurves,B.wCurves,B.arrows,B.tips,B.manifold,B.samples,B.waveLabel,B.vector,B.long,B.space,B.manLabel,B.planeLabel,B.plane,B.border,B.refDot,B.refLegend,B.refLabel,B.directions,B.formula,B.pca,B.bases,B.combine,B.crossings,B.gAxes,B.singleP,B.singleW,B.singleArrow,B.singleTip,B.bar,B.barWords,B.cursor,B.liveP,B.liveW,B.liveArrow];CT.show(B.all,0);
}
function rbmFrame(S,k,t){if(k>0&&t===0)return;var B=S.el.rbm3,D=B.D,u=CT.seg(t,0,.65);
 if(k===0){var q=CT.seg(t,0,.22);B.eq.style.left=CT.lerp(70,95,q)+'px';B.eq.style.top=CT.lerp(255,145,q)+'px';B.eq.style.transformOrigin='0 0';B.eq.style.transform='scale('+CT.lerp(1,.65,q)+')';CT.show(B.eq,CT.seg(t,0,.03)*CT.lerp(.16,1,q));R.reveal([B.pTitle,B.pFormula,B.axes.slice(0,2)],CT.seg(t,.22,.35));R.draw(B.singleP,CT.seg(t,.35,.55));R.reveal([B.wTitle,B.rlabel,B.axes[2]],CT.seg(t,.58,.7));R.draw(B.singleW,CT.seg(t,.7,.95));R.reveal(B.waveLabel,CT.seg(t,.9,1));return;}
 if(k===1){B.samples.forEach(function(e,i){R.reveal(e,CT.seg(t,i*.25/B.samples.length,.55+i*.25/B.samples.length));});CT.show(B.sampleArrow,CT.seg(t,.55,.65));R.draw(B.sampleArrow.children[0],CT.seg(t,.55,.75));CT.show(B.sampleArrow.children[1],CT.seg(t,.7,.75));R.reveal(B.vector,CT.seg(t,.75,1));return;}
 if(k===2){R.reveal([B.space,B.gAxes],CT.seg(t,0,.25));CT.show(B.singleArrow,1);R.draw(B.singleArrow.children[0],CT.seg(t,.25,.7));CT.show(B.singleArrow.children[1],CT.seg(t,.65,.8));R.reveal(B.singleTip,CT.seg(t,.8,1));return;}
 if(k===3){CT.show([B.pTitle,B.wTitle,B.singleP,B.singleW,B.singleArrow,B.singleTip,B.samples,B.vector,B.sampleArrow,B.waveLabel],1-u);R.reveal([B.fTitles,B.bar,B.barWords],u);
  B.pCurves.forEach(function(e,i){R.draw(e,CT.seg(t,i*.018,.35+i*.018));});B.wCurves.forEach(function(e,i){R.draw(e,CT.seg(t,i*.018,.35+i*.018));});
  B.arrows.forEach(function(e,i){CT.show(e,1);R.draw(e.children[0],CT.seg(t,i*.018,.35+i*.018));CT.show(e.children[1],CT.seg(t,.3+i*.018,.35+i*.018));});R.reveal(B.tips,CT.seg(t,.8,1));
  var sweep=CT.seg(t,.52,1),z=(sweep<.5?sweep*2:2-sweep*2)*(D.depth.length-1),j=Math.min(D.depth.length-2,Math.floor(z)),f=z-j,c=color(z/(D.depth.length-1));
  [[B.liveP,'potential',B.px,B.py],[B.liveW,'wave',B.wx,B.wy]].forEach(function(q){q[0].setAttribute('d',CT.line(D.r.map(function(r,i){return[q[2](r),q[3](CT.lerp(D[q[1]][j][i],D[q[1]][j+1][i],f))];})));tint(q[0],c);q[0].style.strokeWidth='5px';});
  var v=D.geom[j].map(function(x,i){return CT.lerp(x,D.geom[j+1][i],f);});setArrow(B.liveArrow,B.origin,B.proj(v));tintArrow(B.liveArrow,c);var highlight=CT.seg(t,.52,.57)*(1-CT.seg(t,.92,1));CT.show([B.liveP,B.liveW,B.liveArrow],highlight);B.pCurves.forEach(function(e,i){CT.show(e,CT.seg(t,i*.018,i*.018+.02)*CT.lerp(1,.2,highlight));});B.wCurves.forEach(function(e,i){CT.show(e,CT.seg(t,i*.018,i*.018+.02)*CT.lerp(1,.2,highlight));});B.arrows.forEach(function(e,i){CT.show(e,CT.seg(t,i*.018,i*.018+.02)*CT.lerp(1,.15,highlight));});
  var y=CT.lerp(545,385,z/(D.depth.length-1));setArrow(B.cursor,[785,y],[815,y]);tintArrow(B.cursor,c);CT.show(B.cursor,u);return;}
 if(k===4){CT.show([B.liveP,B.liveW,B.liveArrow],0);CT.show([B.pCurves,B.wCurves],1);CT.show(B.arrows,CT.lerp(1,.18,u));B.manifold.forEach(function(e,i){R.draw(e,CT.seg(t,i*.5/B.manifold.length,.45+i*.5/B.manifold.length));});CT.show(B.long,1-u);R.reveal(B.manLabel,CT.seg(t,.75,1));return;}
 if(k===5){R.reveal([B.plane,B.border,B.crossings],CT.seg(t,0,.55));B.manifold.forEach(function(e,i){var below=(D.geom[i][2]+D.geom[i+1][2])<0;CT.show(e,CT.lerp(1,below?.28:1,u));});B.tips.forEach(function(e,i){CT.show(e,CT.lerp(1,D.geom[D.train_idx[i]][2]<0?.35:1,u));});R.reveal([B.directions,B.planeLabel,B.refDot],CT.seg(t,.65,1));return;}
 if(k===7){R.reveal(B.combine,CT.seg(t,0,.25));CT.show(B.formula,1);B.termSpans.forEach(function(e,j){CT.show(e,CT.seg(t,.2+j*.12,.35+j*.12));});['coef1','coef2'].forEach(function(k,i){var e=B.formula.querySelector('[data-ct-part='+k+']'),a=e.getBoundingClientRect(),root=S.root.getBoundingClientRect(),scale=root.width/1920;setArrow(B.coordArrows[i],[(a.left+a.width/2-root.left)/scale,(a.bottom-root.top)/scale+12],[i?1550:1430,675]);});R.reveal([B.emulated,B.coordLabel,B.coordArrows],CT.seg(t,.8,1));return;}
 if(k===8){CT.show([B.bases,B.combine,B.pca],CT.lerp(1,.2,CT.seg(t,0,.25)));CT.show([B.coordArrows,B.coordLabel],1-CT.seg(t,0,.25));B.terms.forEach(function(e){e.style.top=CT.lerp(490,360,CT.seg(t,0,.35))+'px';});B.emulated.style.top=CT.lerp(405,280,CT.seg(t,0,.35))+'px';R.reveal(B.galerkinItems[0],CT.seg(t,.15,.35));R.reveal([B.projArrow,B.projLabel],CT.seg(t,.35,.5));R.reveal(B.galerkinItems[1],CT.seg(t,.5,.75));R.reveal(B.galerkinItems[2],CT.seg(t,.75,1));return;}
 if(k===9){R.reveal(B.projBox,CT.seg(t,.2,.7));CT.show([B.terms,B.emulated],CT.lerp(1,.25,u));CT.show(B.bridge,0);return;}
 B.formula.style.top='490px';B.emulated.style.top='405px';var move=CT.seg(t,0,.35);B.eq.style.left=CT.lerp(95,1000,move)+'px';B.eq.style.transformOrigin='0 0';B.eq.style.transform='scale('+CT.lerp(.65,.65,move)+')';CT.show(B.eq,1-CT.seg(t,0,.2));B.ham.style.left=CT.lerp(95,1000,move)+'px';CT.show(B.ham,CT.seg(t,.1,.35));CT.show([B.galerkinItems,B.bridge],0);CT.show([B.tag,B.refLegend,B.refLabel,B.long],0);CT.show(B.space,1-CT.seg(t,0,.15));CT.show([B.fTitles[0],B.pFormula,B.axes.slice(0,2),B.pCurves,B.bar,B.barWords,B.cursor],1-CT.seg(t,0,.15));
 B.components.forEach(function(e,j){var v=CT.seg(t,.15+j*.2,.35+j*.2);CT.show(e,CT.seg(t,.12+j*.2,.15+j*.2));var row=j===0?D.ref:D.basis[j-1],sy=CT.scale(d3.extent(row),[340+j*240,200+j*240]);e.setAttribute('d',CT.line(D.r.map(function(r,i){return[B.wx(r),CT.lerp(B.wy(row[i]),sy(row[i]),v)];})));R.reveal(B.bases[j*2+1],v);});
 CT.show(B.fTitles[1],1-CT.seg(t,.15,.3));CT.show([B.wCurves,B.axes[2],B.rlabel],1-CT.seg(t,.65,.8));CT.show([B.directions,B.crossings,B.plane,B.border,B.planeLabel,B.manLabel,B.manifold,B.tips,B.arrows,B.gAxes,B.refDot],1-CT.seg(t,.75,.9));CT.show([B.formula,B.combine,B.emulated,B.coordLabel,B.coordArrows],0);R.reveal(B.pca,CT.seg(t,.35,.55));

}
CT.lib('review3',{pathBuild:pathBuild,pathFrame:pathFrame,rbmBuild:rbmBuild,rbmFrame:rbmFrame,depthColor:color});
})();
