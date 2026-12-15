"use strict";

window.LROMOnlineFit = (() => {
  const q = (ordered,p) => ordered[Math.floor((ordered.length-1)*p)];
  function random(seed) {
    let state = seed >>> 0;
    return () => ((state = (Math.imul(1664525,state)+1013904223)>>>0)+.5)/4294967296;
  }
  const gaussian = rand => Math.sqrt(-2*Math.log(rand()))*Math.cos(2*Math.PI*rand());
  const wait = () => new Promise(resolve => setTimeout(resolve, 0));

  function splitRhat(samples, walkers, dimension) {
    const length = Math.floor(samples.length / (2 * walkers));
    if (length < 4) return null;
    let worst = 1;
    for (let j = 0; j < dimension; j++) {
      const means = [], variances = [];
      for (let i = 0; i < 2 * walkers; i++) {
        const values = Array.from({length}, (_, k) =>
          samples[(k + Math.floor(i / walkers) * length) * walkers + i % walkers].parameters[j]);
        const mean = values.reduce((sum,value)=>sum+value,0)/length;
        means.push(mean);
        variances.push(values.reduce((sum,value)=>sum+(value-mean)**2,0)/(length-1));
      }
      const mean = means.reduce((sum,value)=>sum+value,0)/means.length;
      const w = variances.reduce((sum,value)=>sum+value,0)/variances.length;
      const b = length*means.reduce((sum,value)=>sum+(value-mean)**2,0)/(means.length-1);
      worst = Math.max(worst, w > 0 ? Math.sqrt(((length-1)*w+b)/(length*w)) : Infinity);
    }
    return worst;
  }

  function config(model, points, plotAngles, options) {
    const {center, widths, indices, divisor=1, prior=1, seed=4108, bounds, initial, sweeps=240} = options;
    const limits = bounds ?? indices.map((_,i)=>[center[i]-widths[i],center[i]+widths[i]]);
    const toUnit = row => row.map((value,i)=>(value-center[i])/widths[i]);
    const physical = row => row.map((value,i)=>center[i]+widths[i]*value);
    const allowed = limits.map(([lo,hi],i)=>[(lo-center[i])/widths[i],(hi-center[i])/widths[i]]);
    const dimension = indices.length, walkers = options.walkers ?? Math.max(12,2*dimension+2);
    const burn = options.resume?.burn ?? Math.floor(sweeps/3);
    const rand = options.resume?.rand ?? random(seed), full = options.potential;
    const accounting = {evaluations:options.resume?.accounting.evaluations??0};
    const start = toUnit(initial ?? center);
    const evaluate = u => {
      if (u.some((value,i)=>value<allowed[i][0] || value>allowed[i][1])) return null;
      const parameters = physical(u);
      const omega = [...full];
      indices.forEach((index,i)=>{
        for(const column of Array.isArray(index)?index:[index]) omega[column]=parameters[i];
      });
      accounting.evaluations++;
      const prediction = model.predict(omega);
      if (!prediction?.every(value=>Number.isFinite(value)&&value>0)) return null;
      let loss=0;
      for(const [i,[,value,error]] of points.entries()){
        const logSpace=options.errorModel==="log";
        const residual=logSpace?Math.log(prediction[i]/value):prediction[i]-value;
        const sigma=logSpace?Math.hypot(error/value,options.discrepancy??0):error;
        const u2=(residual/sigma)**2;
        loss+=options.family==="student"?5*Math.log1p(u2/4)+2*Math.log(sigma):u2+2*Math.log(sigma);
      }
      const priorPenalty = u.reduce((sum,value,i)=>{
        const sd=Array.isArray(prior)?prior[i]:prior;
        return sum + (Number.isFinite(sd)?(value/sd)**2:0);
      },0);
      const logP = -.5*(loss/divisor + priorPenalty);
      return {u, parameters, logP, curve:prediction.slice(points.length)};
    };
    return {start,allowed,dimension,walkers,burn,rand,evaluate,sweeps,plotAngles,accounting};
  }

  async function run(model,points,plotAngles,options,{update,aborted}) {
    const {start,allowed,dimension,walkers,burn,rand,evaluate,sweeps,accounting}=config(model,points,plotAngles,options);
    if(!Number.isInteger(walkers)||walkers<4||walkers>64) throw new Error("Choose between 4 and 64 walkers.");
    const started=performance.now(), resume=options.resume, offset=resume?.step??0;
    const chain = resume?.chain.slice() ?? Array.from({length:walkers},()=>{
      for(let attempt=0;attempt<30;attempt++) {
        const u = start.map((value,i)=>Math.min(allowed[i][1],Math.max(allowed[i][0],value+.13*gaussian(rand))));
        const state = evaluate(u); if(state) return state;
      }
      throw new Error("The model returned no finite predictions near the initial potential.");
    });
    const samples=resume?.samples.slice()??[], trace=resume?.trace.slice()??[];
    let accepted=resume?.accepted??0, attempts=resume?.attempts??0, last=performance.now();
    for(let step=offset;step<offset+sweeps;step++){
      if(aborted()) return null;
      // Alternate complementary halves. Donors remain fixed while a half is updated.
      for(let half=0;half<2;half++){
        const donors=chain.filter((_,i)=>i%2!==half);
        for(let i=half;i<walkers;i+=2){
          const a=Math.floor(rand()*donors.length), neighbor=Math.floor(rand()*(donors.length-1));
          const b=neighbor>=a?neighbor+1:neighbor;
          const factor=rand()<.1?1:2.38/Math.sqrt(2*dimension);
          const differential=rand()>.12;
          const next=evaluate(chain[i].u.map((value,j)=>value+(differential?factor*(donors[a].u[j]-donors[b].u[j]):0)
            +(differential?.007:.12)*gaussian(rand)));
          attempts++;
          if(next && Math.log(rand())<next.logP-chain[i].logP){chain[i]=next;accepted++;}
        }
      }
      if(step>=burn && (step-burn)%2===0) samples.push(...chain);
      trace.push(chain.map(walker=>walker.parameters));
      const done=step===offset+sweeps-1, elapsed=(resume?.elapsed??0)+(performance.now()-started)/1000;
      const delay=options.pace?.() ?? 0;
      if(done || delay || step===offset || performance.now()-last>100) {
        update({samples, walkers:chain, trace, step:step+1, sweeps:offset+sweeps, burn, acceptance:accepted/attempts, done,
          elapsed,evaluations:accounting.evaluations,
          checkpoint:{rand,accounting,burn,chain,samples,trace,step:step+1,elapsed,accepted,attempts},
          splitRhat:done ? splitRhat(samples,walkers,dimension) : null});
        if(delay && !done) await new Promise(resolve=>setTimeout(resolve,delay));
        else await wait();
        last=performance.now();
      } else if(step%2===0) await wait();
    }
    return samples;
  }
  function rate(state) {
    const {elapsed,evaluations,samples}=state;
    if(!(elapsed>0))return "";
    return elapsed.toFixed(1)+" s · "+evaluations.toLocaleString()+" likelihood evaluations · "+
      Math.round(evaluations/elapsed).toLocaleString()+"/s · "+Math.round(samples.length/elapsed).toLocaleString()+" retained states/s";
  }
  function traces(svg, trace, column, name, burn) {
    if(!trace?.length){svg.replaceChildren();return;}
    const stride=Math.max(1,Math.ceil(trace.length/390));
    const series=trace[0].map((_,walker)=>({
      color:"hsl("+((walker*137.5)%360)+" 65% 68%)", opacity:.52,
      points:trace.flatMap((row,step)=>step%stride===0?[[step+1,row[walker][column]]]:[]),
    }));
    const values=series.flatMap(row=>row.points.map(point=>point[1]));
    const lo=Math.min(...values),hi=Math.max(...values),pad=Math.max((hi-lo)*.05,1e-7);
    CompanionPlot.draw(svg,{x:[0,Math.max(2,trace.length)],y:[lo-pad,hi+pad],xLabel:"Sweep",yLabel:name,
      zones:[[0,Math.min(burn,trace.length)]],series});
  }
  function convergence(state) {
    if (state.splitRhat === null) return "";
    return " · split R̂ " + (Number.isFinite(state.splitRhat) ? state.splitRhat.toFixed(2) : "unresolved") +
      (state.splitRhat > 1.1 ? " · some chains still disagree" : "");
  }

  function draw(svg, angles, measurements, samples, reference, label, discrepancy = 0) {
    const log = value => Math.log10(Math.max(1e-10,value));
    const observations = measurements.map(([x,y,error])=>({x,y:log(y),yLow:log(Math.max(.1*y,y-error)),yHigh:log(y+error),color:"#f1e7d8",open:true,size:2.6}));
    const series=reference?[{color:"#91a2bb",dash:"5 4",points:Array.from(reference.curve,(y,i)=>[angles[i],log(y)])}]:[];
    const bands=[];
    const values=observations.flatMap(({yLow,yHigh})=>[yLow,yHigh]);
    if(reference) values.push(...reference.curve.map(log));
    for (const {samples:rows,color} of samples) {
      if(!rows.length) continue;
      const stride=Math.max(1,Math.floor(rows.length/220));
      const subset=rows.filter((_,i)=>i%stride===0);
      const stats=angles.map((_,i)=>{
        const curve=subset.map(row=>row.curve[i]).sort((a,b)=>a-b);
        return [.025,.5,.975].map(p=>log(q(curve,p)));
      });
      const points = col => stats.map((row,i)=>[angles[i],row[col]]);
      bands.push({lower:points(0),upper:points(2),color,opacity:.23});
      series.push({points:points(1),color});
      values.push(...stats.flat());
    }
    if(discrepancy>0){
      const center=series.at(-1)?.points;
      if(center){
        const width=discrepancy/Math.LN10, upper=center.map(([x,y])=>[x,y+width]), lower=center.map(([x,y])=>[x,y-width]);
        bands.push({lower,upper,color:"#f5b477",opacity:.22});
        series.push({points:upper,color:"#f5b477",dash:"3 4",width:1.5},{points:lower,color:"#f5b477",dash:"3 4",width:1.5});
        values.push(...lower.map(([,y])=>y),...upper.map(([,y])=>y));
      }
    }
    const lo=values.length?Math.floor(Math.min(...values)):-1;
    const hi=values.length?Math.max(lo+1,Math.ceil(Math.max(...values))):4;
    CompanionPlot.draw(svg,{x:[0,180],y:[lo,hi],xLabel:"Center-of-mass angle [deg]",yLabel:"dσ/dΩ [mb/sr]",
      yTicks:Array.from({length:hi-lo+1},(_,i)=>[lo+i,LROMKinematics.superscript(lo+i)]),dots:observations,series,bands});
    if(label) svg.setAttribute("aria-label",label);
  }

  function corner(svg,names,limits,rows,truth) {
    if(!rows.length){svg.replaceChildren();return;}
    const ns="http://www.w3.org/2000/svg", n=names.length;
    const size=100, gap=8, left=75, top=17;
    const add=(tag,attrs,text)=>{
      const el=document.createElementNS(ns,tag);
      for(const [key,val] of Object.entries(attrs)) el.setAttribute(key,val);
      if(text!==undefined) el.textContent=text;
      svg.append(el); return el;
    };
    const extent=left+n*(size+gap);
    svg.setAttribute("viewBox","0 0 "+extent+" "+(top+n*(size+gap)+36));
    svg.replaceChildren();
    const stride=Math.max(1,Math.floor(rows.length/330)), sample=rows.filter((_,i)=>i%stride===0).map(row=>row.parameters);
    const normalized=(value,i)=>Math.max(0,Math.min(1,(value-limits[i][0])/(limits[i][1]-limits[i][0])));
    for(let i=0;i<n;i++){
      add("text",{x:left-7,y:top+i*(size+gap)+size/2,"text-anchor":"end",fill:"#b9c8de","font-size":12},names[i]);
      const bottomX=left+i*(size+gap), bottomY=top+n*(size+gap);
      for(const [index,value] of limits[i].entries()) {
        add("text",{x:bottomX+index*size,y:bottomY+4,"text-anchor":index?"end":"start",fill:"#a5b6ce","font-size":9},value.toPrecision(3));
      }
      add("text",{x:bottomX+size/2,y:bottomY+21,"text-anchor":"middle",fill:"#b9c8de","font-size":12},names[i]);
      for(let j=0;j<=i;j++){
        const x=left+j*(size+gap),y=top+i*(size+gap);
        add("rect",{x,y,width:size,height:size,rx:3,fill:"#151e31",stroke:"#344866"});
        if(i===j){
          const bins=Array(17).fill(0);
          for(const row of sample) bins[Math.min(16,Math.floor(normalized(row[i],i)*17))]++;
          const peak=Math.max(...bins);
          bins.forEach((value,b)=>add("rect",{x:x+b*size/17,y:y+size-value*(size-7)/peak,width:size/17-1,height:value*(size-7)/peak,fill:"#7bb9df"}));
          if(truth){const xx=x+normalized(truth[i],i)*size;add("line",{x1:xx,x2:xx,y1:y,y2:y+size,stroke:"#ffb275","stroke-width":2});}
        } else {
          const path=sample.map(row=>"M"+(x+normalized(row[j],j)*size).toFixed(1)+" "+(y+(1-normalized(row[i],i))*size).toFixed(1)+"h.2").join("");
          add("path",{d:path,stroke:"#91d7f6","stroke-width":2.7,"stroke-linecap":"round",opacity:.6});
          if(truth)add("circle",{cx:x+normalized(truth[j],j)*size,cy:y+(1-normalized(truth[i],i))*size,r:3.5,fill:"#ffb275",stroke:"#131725"});
        }
      }
    }
  }
  return {run,draw,corner,random,gaussian,convergence,rate,traces};
})();




