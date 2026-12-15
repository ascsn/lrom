(function(){
'use strict';
function label(S,k,x,y,w,cls,size){return S.label(k,x,y,{w:w||700,cls:cls||'',size:size||'body'});}
function line(S,p,cls,role,data){return S.add('path',{d:CT.line(p),role:role||'series',cls:cls==='ct-muted'?'ct-cat5':cls||'',data:data||'teaching.r'});}
function arrow(S,x,y,x2,y2,cls){var g=S.g({}),ang=Math.atan2(y2-y,x2-x),len=18;S.add('path',{role:'series',cls:cls||'',d:CT.line([[x,y],[x2-len*.72*Math.cos(ang),y2-len*.72*Math.sin(ang)]]),style:{translate:'0px 0px'}},g);S.add('path',{role:'series',cls:cls||'',d:CT.line([[x2-len*Math.cos(ang-.5),y2-len*Math.sin(ang-.5)],[x2,y2],[x2-len*Math.cos(ang+.5),y2-len*Math.sin(ang+.5)]])+'Z',style:{fill:'currentColor',strokeWidth:'0px'},'data-ct-arrowhead':'filled'},g);return g;}
function chart(S,box,xs,ys,key,cls){var ymin=Math.min.apply(null,ys),ymax=Math.max.apply(null,ys);if(ymax-ymin<1e-8)ymax=ymin+1; var sx=CT.scale([Math.min.apply(null,xs),Math.max.apply(null,xs)],[box[0],box[0]+box[2]]),sy=CT.scale([ymin-.12*(ymax-ymin),ymax+.12*(ymax-ymin)],[box[1]+box[3],box[1]]);line(S,[[box[0],box[1]],[box[0],box[1]+box[3]],[box[0]+box[2],box[1]+box[3]]],'','axis');return {sx:sx,sy:sy,curve:line(S,xs.map(function(x,i){return[sx(x),sy(ys[i])];}),cls,'series',key)};}
function wave(S,box,k,cls){var D=S.D.teaching,all=D.wave.flat(),lo=Math.min.apply(null,all),hi=Math.max.apply(null,all),sx=CT.scale(d3.extent(D.r),[box[0],box[0]+box[2]]),sy=CT.scale([lo-.2,hi+.2],[box[1]+box[3],box[1]]);line(S,[[box[0],box[1]],[box[0],box[1]+box[3]],[box[0]+box[2],box[1]+box[3]]],'','axis');var el=line(S,D.r.map(function(r,i){return[sx(r),sy(D.wave[k][i])];}),cls,'series','teaching.wave');return{el:el,sx:sx,sy:sy};}
function morph(S,W,k,field){var D=S.D.teaching,rows=D[field||'wave'],j=Math.floor(k),f=k-j; j=Math.min(rows.length-1,j); var b=rows[Math.min(rows.length-1,j+1)];CT.attr(W.el,{d:CT.line(D.r.map(function(r,i){return[W.sx(r),W.sy(CT.lerp(rows[j][i],b[i],f))];}))});}
function family(S,box){var D=S.D.teaching;var W=wave(S,box,0,'ct-cat1'),els=[W.el];[10,20,30,40,50,60,70,80].forEach(function(k,i){els.push(line(S,D.r.map(function(r,j){return[W.sx(r),W.sy(D.wave[k][j])];}),'ct-cat'+((i+1)%8+1),'series','teaching.wave'));});return{W:W,els:els};}
function paths(S){
 var out=[];out.push(label(S,'parameters_tex',90,235,520));out.push(label(S,'radial_tex',60,365,610,'','label'));out.push(label(S,'potential_tex',70,535,570,'','label'));
 out.push(label(S,'full',710,215,490,'ct-cat4'));out.push(label(S,'many',710,270,510,'ct-muted','label'));
 out.push(label(S,'reduced',710,600,490,'ct-cat3'));out.push(label(S,'few',710,655,510,'ct-muted','label'));
 arrow(S,550,325,690,325,'ct-cat4');arrow(S,550,650,690,650,'ct-cat3');arrow(S,1230,325,1480,445,'ct-cat4');arrow(S,1230,675,1480,570,'ct-cat3');
 out.push(label(S,'observable_tex',1490,345,350));out.push(label(S,'observable',1490,650,350,'ct-muted','label'));
 var D=S.D.teaching;var W=wave(S,[730,340,460,155],40,'ct-cat4');out.push(W.el);
 out.push(label(S,'reconstruct_tex',680,740,710,'ct-cat3','label'));
 var pts=Array.from({length:90},function(_,i){var x=i/89;return[1500+x*300,600-150*Math.exp(-x*3)*(1+.18*Math.sin(x*30))];});out.push(line(S,pts,'ct-cat3'));
 // Calcium schematic: context, not data.
 for(var i=0;i<40;i++){var q=i*2.399,rad=16*Math.sqrt(i);out.push(S.add('circle',{role:i%2?'object':'object-2',cx:320+rad*Math.cos(q),cy:735+rad*Math.sin(q),r:17}));}
 out.push(label(S,'nucleus',205,865,270,'ct-muted','label'));
 return out;
}
function demo(S,src){
 var f=S.hel('iframe',{src:src,title:S.str('demo_title'),style:{position:'absolute',left:'55px',top:'190px',width:'1810px',height:'735px',border:'0',background:'var(--ct-bg)',pointerEvents:'auto'}},S.html);
 S.el.frame=f;S.el.preset={u:0};f.addEventListener('load',function(){f.contentWindow.postMessage({type:'lrom-preset',u:S.el.preset.u},'*');});
 f.addEventListener('click',function(e){e.stopPropagation();});return f;
}
function preset(S,u){S.el.preset={u:u};S.el.frame.contentWindow.postMessage({type:'lrom-preset',u:u},'*');}
function references(S){var els=[];for(var i=1;i<=4;i++){var a=S.hel('a',{href:S.str('url'+i),target:'_blank',rel:'noopener',text:S.str('ref'+i),style:{position:'absolute',left:'120px',top:(690+i*48)+'px',fontSize:'var(--ct-size-small)',color:'var(--ct-muted)',pointerEvents:'auto'}},S.html);a.setAttribute('data-ct-slot','successes/labels/ref'+i);els.push(a);}return els;}
function unseen(S,W,t){var D=S.D.teaching;CT.attr(W.el,{d:CT.line(D.r.map(function(r,i){return[W.sx(r),W.sy(CT.lerp(D.wave[80][i],D.reconstruction[53][i],CT.seg(t,0,.6)))];}))});}
function modelSpace(S){
 S.el.items=[label(S,'physics',100,190,700),label(S,'lrom',1000,190,750,'ct-cat3')];
 S.el.items.push(arrow(S,180,720,900,720,'ct-cat5'),arrow(S,180,720,180,300,'ct-cat5'),arrow(S,180,720,80,820,'ct-cat5'));
 [[610,340],[700,420],[790,490],[820,570]].forEach(function(q){S.el.items.push(line(S,[[180,720],q],'ct-cat4','ref'));S.el.items.push(S.add('circle',{cx:q[0],cy:q[1],r:10,role:'dot',cls:'ct-cat4'}));});
 S.el.items.push(arrow(S,180,720,840,365,'ct-cat3'));
 S.el.items.push(label(S,'knobs_tex',1000,420,800,'ct-cat3','label'),label(S,'learned_tex',1000,570,800,'ct-cat3','label'),label(S,'space',180,780,750,'ct-muted','label'));
 S.el.arr=arrow(S,180,720,860,290,'ct-cat1');
 S.el.exp=[label(S,'experiment',760,210,220,'ct-cat1'),label(S,'closing',100,880,1740,'','title')];
 CT.show([S.el.items,S.el.exp,S.el.arr],0);
}
window.addEventListener('message',function(e){if(!e.data||e.data.type!=='lrom-nav')return;var frames=document.querySelectorAll('iframe');if(!Array.from(frames).some(function(f){return f.contentWindow===e.source;}))return; if(e.data.key==='next')window.chalktalk.next();if(e.data.key==='prev')window.chalktalk.prev();});
// Links are real controls, so clicks must not advance the deck.
document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('a,button,input,select,iframe'))e.stopPropagation();},true);
CT.lib('science',{label:label,line:line,arrow:arrow,chart:chart,wave:wave,morph:morph,family:family,paths:paths,demo:demo,preset:preset,references:references,unseen:unseen,modelSpace:modelSpace});
})();
