(function(){'use strict';
var H=CT.lib('science');
function each(es,fn){if(Array.isArray(es))es.forEach(function(e){each(e,fn);});else if(es)fn(es);}
function reveal(es,u){CT.show(es,u);each(es,function(e){e.style.translate='0px '+CT.lerp(18,0,u)+'px';});}
function entry(S,u){reveal([S.svg,S.html],CT.seg(u,0,.35));}
function draw(es,u){each(es,function(e){CT.show(e,u>0?1:0);if(e.tagName&&e.tagName.toLowerCase()==='path')CT.drawOn(e,u);});}
function drawArrow(g,u){draw(g.children[0],u);draw(g.children[1],CT.seg(u,.85,1));}
function group(S){return S.g({});}
function path(S,pts,cls,parent,role,data){return S.add('path',{d:CT.line(pts),role:role||'series',cls:cls||'',data:data||'teaching.r',style:{translate:'0px 0px'}},parent);}
function arrow(S,a,b,cls,parent){var g=S.g({},parent),ang=Math.atan2(b[1]-a[1],b[0]-a[0]),n=13;path(S,[a,[b[0]-n*.72*Math.cos(ang),b[1]-n*.72*Math.sin(ang)]],cls,g);S.add('path',{d:CT.line([[b[0]-n*Math.cos(ang-.5),b[1]-n*Math.sin(ang-.5)],b,[b[0]-n*Math.cos(ang+.5),b[1]-n*Math.sin(ang+.5)]])+'Z',role:'series',cls:cls||'',style:{fill:'currentColor',strokeWidth:'0px'},'data-ct-arrowhead':'filled'},g);return g;}
function l(S,key,x,y,w,cls,size){return H.label(S,key,x,y,w,cls,size);}
function bracket(S,x,y,w,h,cls){var g=group(S);path(S,[[x+25,y],[x,y],[x,y+h],[x+25,y+h]],cls,g);path(S,[[x+w-25,y],[x+w,y],[x+w,y+h],[x+w-25,y+h]],cls,g);return g;}
function titleBuild(S){var E=S.el;E.outer=l(S,'outer',150,180,1400,'ct-cat3','display');E.inner=l(S,'inner',350,330,1200,'','display');E.compute=l(S,'compute',650,460,1100,'ct-cat2','display');E.model=l(S,'model',590,635,1170,'','title');E.outerBracket=bracket(S,260,310,1140,440,'ct-cat3');E.innerBracket=bracket(S,610,450,650,110,'ct-cat2');E.speaker=l(S,'speaker',150,885,1000);E.email=l(S,'email',150,940,1000,'ct-muted','label');E.explain=[l(S,'emulators',100,340,720,'ct-cat2'),l(S,'building',100,220,720,'ct-cat3'),l(S,'discovery',100,600,720,'ct-cat1')];E.all=[E.outer,E.inner,E.compute,E.model,E.outerBracket,E.innerBracket,E.speaker,E.email];CT.show([E.all,E.explain],0);[E.outerBracket,E.innerBracket].forEach(function(e){e.setAttribute('transform','translate(0,0) scale(1)');});[E.outer,E.inner,E.compute,E.model].forEach(function(e){e.style.transformOrigin='0 0';e.style.transform='scale(1)';});}
function titleFrame(S,t,expand){var E=S.el;if(!expand){E.all.forEach(function(e,i){reveal(e,CT.seg(t,i*.025,.65+i*.025));});return;}var u=CT.seg(t,0,.65);CT.show(E.all,1);[[E.outer,150,180],[E.inner,350,330],[E.compute,650,460],[E.model,590,635]].forEach(function(q){var e=q[0],x=q[1],y=q[2];e.style.left=CT.lerp(x,900+(x-150)*.55,u)+'px';e.style.top=CT.lerp(y,250+(y-180)*.55,u)+'px';e.style.transformOrigin='0 0';e.style.transform='scale('+CT.lerp(1,.55,u)+')';});[E.outerBracket,E.innerBracket].forEach(function(e){e.setAttribute('transform','translate('+817.5*u+','+151*u+') scale('+CT.lerp(1,.55,u)+')');});CT.show([E.speaker,E.email],1);E.explain.forEach(function(e,i){reveal(e,CT.seg(t,.65+i*.06,.85+i*.06));});}
// Source-page-ten composition: parameter fan -> many/few internal values -> observable.
function pathwaysBuild(S,learned){var E=S.el,D=S.D.teaching;E.context=[];E.full=[];E.reduced=[];E.output=[];
 E.context.push(l(S,'context',70,145,800,'ct-muted','label'),l(S,'radial_tex',70,230,690,'','label'),l(S,'potential_tex',70,360,690,'','label'),l(S,'parameters_tex',70,545,620,'','label'));
 E.context.push(l(S,'parameters',70,485,600));
 // Compact spherical nucleus from a regular three-dimensional lattice, not a spiral.
 var nucleus=window.NucleusAlternative.mountChalkTalk(S,{spacing:27,radius:12});
 E.context.push(nucleus,l(S,'nucleus',1570,170,270,'','title'),arrow(S,[1490,300],[1565,300],'ct-cat2'),arrow(S,[1720,265],[1810,205],'ct-cat2'));S.add('circle',{cx:1480,cy:300,r:12,role:'dot',cls:'ct-cat2'},nucleus);
 E.full.push(l(S,'full',1030,150,480,'ct-cat4'),l(S,'many',970,680,530,'ct-cat4','label'));
 var source=[680,500],sink=[1510,500],ys=[270,330,520,580,640];
 ys.forEach(function(y,i){E.full.push(arrow(S,source,[1000,y],'ct-cat4'),arrow(S,[1060,y],sink,'ct-cat4'));var g=group(S);[8,4,0].forEach(function(d){S.add('rect',{x:1000+d,y:y-20-d,width:42,height:36,role:'shape',cls:'ct-cat4'},g);});E.full.push(g);});
 var sx=CT.scale(d3.extent(D.r),[900,1270]),sy=CT.scale(d3.extent(D.wave[40]),[480,375]);E.full.push(path(S,D.r.map(function(r,i){return[sx(r),sy(D.wave[40][i])];}),'ct-cat4',null,'series','teaching.wave'),l(S,'wave_tex',1120,345,250,'','label'));
 E.output.push(l(S,'observable_tex',1510,440,350,'','title'),l(S,'observable',1510,575,350,'ct-muted','label'));
 var xs=Array.from({length:85},function(_,i){var q=i/84;return[1515+q*300,765-135*Math.exp(-q*2)*(1+.28*Math.cos(q*28))];});E.output.push(path(S,xs,'ct-cat2'),l(S,'theta',1730,790,160,'ct-muted','small'));
 E.reduced.push(l(S,'reduced',990,725,500,'ct-cat3'),l(S,'few',980,910,500,'ct-cat3','label'));
 [790,840,890].forEach(function(y){E.reduced.push(arrow(S,source,[1030,y],'ct-cat3'),arrow(S,[1065,y],[1510,840],'ct-cat3'));var g=group(S);S.add('rect',{x:1030,y:y-14,width:28,height:28,role:'shape',cls:'ct-cat3'},g);E.reduced.push(g);});
 E.reduced.push(l(S,'reduced_observable_tex',1540,820,140,'ct-cat3','title'));E.reduced.push(l(S,'reconstruct_tex',70,760,720,'ct-cat3','label'));if(learned)E.reduced.push(l(S,'learn_tex',70,850,810,'ct-cat3','label'));
 CT.show([E.context,E.full,E.reduced,E.output],0);
}
function pathwaysFrame(S,t,k){var E=S.el;if(k===0){reveal(E.context,CT.seg(t,0,.5));return;}CT.show(E.context,1);if(k===1){E.full.forEach(function(e,i){reveal(e,CT.seg(t,.35*i/E.full.length,.65+.35*i/E.full.length));});reveal(E.output,CT.seg(t,.65,1));return;}CT.show([E.full,E.output],1);E.reduced.forEach(function(e,i){reveal(e,CT.seg(t,.3*i/E.reduced.length,.65+.3*i/E.reduced.length));});}
function axes(S,box){return path(S,[[box[0],box[1]],[box[0],box[1]+box[3]],[box[0]+box[2],box[1]+box[3]]],'',null,'axis');}
function rbmBuild(S){var E=S.el,D=S.D.teaching;E.rbm={};var B=E.rbm;
 B.eq=l(S,'schrodinger_tex',95,145,1730,'','label');B.tag=l(S,'tag',95,920,1720,'ct-muted','small');
 B.pTitle=l(S,'potential',100,260,650);B.wTitle=l(S,'wave',100,565,650);B.familyTitles=[l(S,'potential_family',100,260,650),l(S,'wave_family',100,565,650)];B.rlabel=l(S,'radius',670,855,170,'ct-muted','small');
 B.px=CT.scale(d3.extent(D.r),[110,750]);B.py=CT.scale(d3.extent(D.potential.flat()),[510,330]);B.wx=CT.scale(d3.extent(D.r),[110,750]);B.wy=CT.scale(d3.extent(D.wave.flat()),[840,640]);B.axes=[axes(S,[110,320,640,190]),axes(S,[110,625,640,220])];
 B.pCurves=[];B.wCurves=[];B.arrows=[];B.tips=[];B.manifold=[];
 B.proj=function(v,flat){return[1360+v[0]*210+v[1]*130,590-v[0]*65+v[1]*100-(flat?0:v[2]*36)];};
 B.origin=[1160,820];B.center=[1360,590];B.gAxes=[arrow(S,B.origin,[1780,820],'ct-cat5'),arrow(S,B.origin,[1160,350],'ct-cat5'),arrow(S,B.origin,[1050,900],'ct-cat5')];
 var ids=D.train_idx;ids.forEach(function(k,i){var cls='ct-cat'+(i%8+1);B.pCurves.push(path(S,D.r.map(function(r,j){return[B.px(r),B.py(D.potential[k][j])];}),cls,null,'series','teaching.potential'));B.wCurves.push(path(S,D.r.map(function(r,j){return[B.wx(r),B.wy(D.wave[k][j])];}),cls,null,'series','teaching.wave'));var tip=B.proj(D.geom[k]);B.arrows.push(arrow(S,B.origin,tip,cls));B.tips.push(S.add('circle',{cx:tip[0],cy:tip[1],r:7,role:'dot',cls:cls,data:'teaching.geom'}));});
 for(var i=0;i<D.geom.length-1;i++){B.manifold.push(path(S,[B.proj(D.geom[i]),B.proj(D.geom[i+1])],'ct-cat'+(Math.floor(i/10)%8+1),null,'series','teaching.geom'));}
 B.samples=[];for(var j=0;j<D.r.length;j+=4)B.samples.push(S.add('circle',{cx:B.wx(D.r[j]),cy:B.wy(D.wave[40][j]),r:4,role:'dot',cls:'ct-cat5',data:'teaching.wave'}));
 B.vector=l(S,'vector_tex',820,620,290,'','label');B.long=l(S,'long',1270,880,580,'ct-muted','label');B.functionSpace=l(S,'function_space',1110,255,750,'ct-muted','label');
 B.curveLabel=l(S,'manifold',1370,375,480,'ct-cat1');B.planeLabel=l(S,'plane',1460,745,390,'ct-cat2');
 var corners=[[-1.15,-1.2,0],[1.15,-1.2,0],[1.15,1.2,0],[-1.15,1.2,0]].map(function(v){return B.proj(v,true);});B.plane=S.add('path',{d:CT.line(corners)+'Z',role:'band',cls:'ct-cat2'});
 // Send the translucent plane behind the manifold and arrows.
 S.svg.insertBefore(B.plane,S.svg.firstChild.nextSibling);
 B.refDot=S.add('circle',{cx:1360,cy:590,r:9,role:'dot',cls:'ct-cat5'});B.refLegend=S.add('circle',{cx:1235,cy:897,r:6,role:'dot',cls:'ct-cat5'});B.refLabel=l(S,'ref',1270,880,540,'ct-muted','label');
 B.directions=[arrow(S,B.center,B.proj([.9,0,0],true),'ct-cat2'),arrow(S,B.center,B.proj([0,.9,0],true),'ct-cat3'),l(S,'phi1',1530,490,200,'ct-cat2','label'),l(S,'phi2',1495,670,200,'ct-cat3','label')];
 B.formula=l(S,'reconstruction_tex',850,135,1010,'ct-cat3','label');B.pca=l(S,'pca',110,270,600,'ct-muted','label');B.bases=[];[0,1].forEach(function(j){var sx=CT.scale(d3.extent(D.r),[110,750]),sy=CT.scale(d3.extent(D.basis[j]),[500+j*300,340+j*300]);B.bases.push(path(S,D.r.map(function(r,i){return[sx(r),sy(D.basis[j][i])];}),'ct-cat'+(j+2),null,'series','teaching.basis'),l(S,'basis'+(j+1),110,525+j*300,650,'ct-cat'+(j+2),'label'));});
 B.all=[B.familyTitles,B.eq,B.tag,B.pTitle,B.wTitle,B.rlabel,B.axes,B.pCurves,B.wCurves,B.arrows,B.tips,B.manifold,B.samples,B.vector,B.long,B.functionSpace,B.curveLabel,B.planeLabel,B.plane,B.refDot,B.refLegend,B.refLabel,B.directions,B.formula,B.pca,B.bases,B.gAxes];CT.show(B.all,0);
}
function rbmFrame(S,k,t){var B=S.el.rbm,u=CT.seg(t,0,.65);if(k===0){reveal([B.eq,B.tag,B.pTitle,B.wTitle,B.rlabel,B.axes],CT.seg(t,0,.2));draw([B.pCurves[4],B.wCurves[4]],CT.seg(t,.2,.7));return;}
 if(k===1){B.samples.forEach(function(e,i){reveal(e,CT.seg(t,i*.25/B.samples.length,.55+i*.25/B.samples.length));});reveal(B.vector,CT.seg(t,.7,1));return;}
 if(k===2){reveal([B.functionSpace,B.gAxes],CT.seg(t,0,.25));drawArrow(B.arrows[4],CT.seg(t,.25,.7));CT.show(B.arrows[4],1);reveal([B.tips[4],B.long],CT.seg(t,.7,1));return;}
 if(k===3){CT.show([B.pTitle,B.wTitle],1-u);reveal(B.familyTitles,u);CT.show(B.samples,1-u);CT.show(B.vector,1-u);B.pCurves.forEach(function(e,i){if(i!==4)draw(e,CT.seg(t,i*.035,.65+i*.035));});B.wCurves.forEach(function(e,i){if(i!==4)draw(e,CT.seg(t,i*.035,.65+i*.035));});B.arrows.forEach(function(e,i){if(i!==4){CT.show(e,1);drawArrow(e,CT.seg(t,i*.035,.65+i*.035));}});reveal(B.tips.filter(function(_,i){return i!==4;}),CT.seg(t,.7,1));return;}
 if(k===4){CT.show(B.arrows,CT.lerp(1,.18,u));B.manifold.forEach(function(e,i){draw(e,CT.seg(t,i*.5/B.manifold.length,.45+i*.5/B.manifold.length));});CT.show(B.long,1-u);reveal(B.curveLabel,CT.seg(t,.75,1));return;}
 if(k===5){reveal(B.plane,CT.seg(t,0,.55));reveal([B.planeLabel,B.refDot,B.refLegend,B.refLabel],CT.seg(t,.65,1));return;}
 if(k===6){CT.show([B.pTitle,B.wTitle],0);CT.show([B.eq,B.familyTitles,B.rlabel,B.axes,B.pCurves,B.wCurves],1-u);reveal([B.directions,B.formula],CT.seg(t,0,.55));draw(B.bases.filter(function(_,i){return i%2===0;}),CT.seg(t,.25,.7));reveal([B.pca,B.bases.filter(function(_,i){return i%2===1;})],CT.seg(t,.75,1));return;}
}
CT.lib('revision',{reveal:reveal,entry:entry,draw:draw,titleBuild:titleBuild,titleFrame:titleFrame,pathwaysBuild:pathwaysBuild,pathwaysFrame:pathwaysFrame,rbmBuild:rbmBuild,rbmFrame:rbmFrame});
})();
