"use strict";

(() => {
  const $ = id => document.getElementById(id);
  const paper = LROM_PAPER, {mesh, waveNumber, energy} = LROM_FIGURE_STUDIES;
  const palette=["#7c80ed","#ad91fb","#e98da9","#f3a66b","#f7d36e"];
  function depthColor(depth){
    const portion=Math.min(1,Math.max(0,(depth-20)/60))*(palette.length-1);
    const index=Math.min(palette.length-2,Math.floor(portion)), fraction=portion-index;
    const rgb=color=>color.slice(1).match(/../g).map(hex=>parseInt(hex,16));
    const start=rgb(palette[index]), end=rgb(palette[index+1]);
    return "rgb("+start.map((value,i)=>Math.round(value+(end[i]-value)*fraction)).join(",")+")";
  }
  const basisColors = ["#e9edf6","#8dccf5","#90d4af","#edab7c","#baa5ef","#e89dba","#c6db87","#7fd9df","#d8a38e"];
  const subs = "₀₁₂₃₄₅₆₇₈";
  const radius = mesh.map(s=>s/waveNumber);
  const radialTicks = [0,2,4,6,8,10].map(x=>[x,x]);
  const gridFields = ["vmin","vmax","nv","rmin","rmax","nr"].map(name=>$("fig-"+name));
  const potential = (r,v,R,a) => -v/(1+Math.exp((r-R)/a));
  const samples = (a,b,n) => Array.from({length:n},(_,i)=>a+(b-a)*i/(n-1));
  const pairs = (x,y) => x.map((r,i)=>[r,y[i]]);

  const mode = $("fig-modes");
  const dif = $("fig-diff");
  let timer, frame;

  const depths = paper.depths.map((depth,i) => {
    const label = document.createElement("label"), input = document.createElement("input"), out = document.createElement("output");

    Object.assign(input,{type:"range",min:20,max:80,step:.1,value:depth,id:"fig-depth-"+i});

    label.append("Depth "+(i+1)+" ",out,input);
    $("fig-depths").append(label);
    const syncColor=()=>{
      out.value=input.value+" MeV";
      label.style.color=input.style.accentColor=depthColor(+input.value);
    };
    input.addEventListener("input",()=>{syncColor();schedulePlots();});
    syncColor();
    return input;
  });

  function wave(v,R,a) {
    const h = (mesh[1]-mesh[0])**2/12;
    const q = radius.map(r=>h*(potential(r,v,R,a)/energy-1));
    const start = mesh.findIndex(s=>s>=1e-10);
    const phi = new Float64Array(mesh.length);
    phi[start] = mesh[start];
    phi[start+1] = mesh[start+1];
    for (let i=start+1; i+1<mesh.length; ++i)
      phi[i+1]=(2*phi[i]*(1+5*q[i])-phi[i-1]*(1-q[i-1]))/(1-q[i+1]);
    return phi;
  }

  function basisOf(reference, snapshots, count) {
    // Jacobi rotations give the right singular modes of the centered snapshots.
    const n=snapshots.length;
    const centered=snapshots.map(shape=>shape.map((x,i)=>x-reference[i]));
    const gram=centered.map(a=>centered.map(b=>a.reduce((sum,v,i)=>sum+v*b[i],0)));
    const vectors=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>Number(i===j)));
    const threshold=Math.max(...gram.map((row,i)=>row[i]))*1e-15;
    for(let sweep=0;sweep<24;sweep++){
      let moved=false;
      for(let i=0;i<n;i++) for(let j=i+1;j<n;j++){
        const entry=gram[i][j];
        if(Math.abs(entry)<=threshold) continue;
        moved=true;
        const angle=Math.atan2(2*entry,gram[j][j]-gram[i][i])/2;
        const c=Math.cos(angle), s=Math.sin(angle);
        const left=gram[i][i], right=gram[j][j];
        gram[i][i]=c*c*left-2*s*c*entry+s*s*right;
        gram[j][j]=s*s*left+2*s*c*entry+c*c*right;
        gram[i][j]=gram[j][i]=0;
        for(let k=0;k<n;k++){
          if(k!==i&&k!==j){
            const a=gram[k][i], b=gram[k][j];
            gram[k][i]=gram[i][k]=c*a-s*b;
            gram[k][j]=gram[j][k]=s*a+c*b;
          }
          const a=vectors[k][i], b=vectors[k][j];
          vectors[k][i]=c*a-s*b;
          vectors[k][j]=s*a+c*b;
        }
      }
      if(!moved) break;
    }
    return gram.map((row,i)=>[row[i],i]).sort((a,b)=>b[0]-a[0])
      .filter(([value])=>value>Math.max(threshold,0)).slice(0,count).map(([,j])=>{
        const shape=mesh.map((_,i)=>centered.reduce((sum,w,k)=>sum+w[i]*vectors[k][j],0));
        const peak=Math.max(...shape.map(Math.abs));
        const first=shape.find(x=>Math.abs(x-shape[0])>1e-6*peak);
        return shape.map(x=>x*(first<shape[0]?-.7:.7)/peak);
      });
  }

  const defaultGrid=()=>+dif.value===paper.reference[2]&&gridFields.map(el=>+el.value).join()==="40,50,5,3.8,4.2,3";
  const depthScale=$("figure-depth-gradient");
  depthScale.style.background="linear-gradient(90deg,"+palette.join(",")+")";
  const plotSamples=radius.flatMap((r,i)=>r<=10.08&&i%2===0?[i]:[]);
  const curvePoints=values=>plotSamples.map(i=>[radius[i],values[i]]);
  function drawPlots() {
    const a=+dif.value;
    $("fig-diff-value").value=a.toFixed(4);
    const potentialLines=[], waveLines=[];
    for(const input of depths){
      const v=+input.value;
      for(const R of [3.76,4.24,4]){
        const style={color:depthColor(v),width:R===4?2.4:1.15,dash:R===4?null:"5 4"};
        potentialLines.push({...style,points:plotSamples.map(i=>[radius[i],potential(radius[i],v,R,a)])});
        waveLines.push({...style,points:curvePoints(wave(v,R,a))});
      }
    }
    const axes={x:[0,10],xTicks:radialTicks,xLabel:"Radial distance r [fm]"};
    const original=defaultGrid();
    const markers=original?paper.predictors:[];
    CompanionPlot.draw($("potential-plot"),{...axes,y:[$("figure-full-depth").checked?-80:-60,0],yLabel:"V(r) [MeV]",series:potentialLines,guides:markers.map(value=>({value,color:"#e9edf6"}))});
    $("paper-predictors").textContent=original?"Vertical guides mark the paper fit’s two MaxVol predictor radii.":"";
    const ymax=1.25;
    CompanionPlot.draw($("wave-plot"),{...axes,y:[-ymax,ymax],yLabel:"Wavefunction φ(r)",series:waveLines});

  }
  function drawBasis(){
    const a=+dif.value, original=defaultGrid();
    const axes={x:[0,10],xTicks:radialTicks,xLabel:"Radial distance r [fm]"};
    const [v0,v1,nv,r0,r1,nr]=gridFields.map(el=>+el.value);
    if(!gridFields.every(el=>el.value!==""&&el.checkValidity())||v0>=v1||r0>=r1){
      $("paper-training").textContent="Enter valid training bounds with each minimum below its maximum.";
      return;
    }
    const maxModes=Math.min(8,nv*nr), requested=Math.min(maxModes,+mode.value||4);
    if(mode.options.length!==maxModes)
      mode.replaceChildren(...Array.from({length:maxModes},(_,i)=>new Option(i+1,i+1)));
    mode.value=requested;
    const reference=wave(45,4,a);
    const saved=original&&requested<=4;
    const modes=saved?paper.basis.slice(0,requested).map(shape=>shape.map(x=>.7*x/Math.max(...shape.map(Math.abs))))
      :basisOf(reference,samples(v0,v1,nv).flatMap(v=>samples(r0,r1,nr).map(r=>wave(v,r,a))),requested);
    const meshX=saved?paper.radialMesh:radius;
    const shapes=[saved?paper.referenceWave:reference,...modes];
    CompanionPlot.draw($("basis-plot"),{...axes,y:[-1,1],yLabel:"Basis functions",series:shapes.map((shape,i)=>({color:basisColors[i],points:pairs(meshX,shape)}))});
    $("basis-legend").replaceChildren(...shapes.map((_,i)=>{
      const label=document.createElement("span");label.style.color=basisColors[i];
      label.append(document.createElement("i"),i?"φ"+subs[i]:"Reference φ꜀");return label;
    }));
    $("paper-training").textContent=nv*nr+" snapshots · "+v0+"–"+v1+" MeV · "+r0+"–"+r1+" fm · "+modes.length+" resolved reduced modes"+(modes.length<requested?" at the numerical rank of this grid.":".");
  }

  function schedulePlots(){
    if(frame)return;
    frame=requestAnimationFrame(()=>{frame=null;drawPlots();});
  }
  function scheduleBasis(){clearTimeout(timer);timer=setTimeout(drawBasis,80);}
  dif.addEventListener("input",()=>{schedulePlots();scheduleBasis();});
  for(const control of [mode,...gridFields]) control.addEventListener("input",()=>{schedulePlots();scheduleBasis();});
  $("figure-full-depth").addEventListener("input",schedulePlots);
  $("paper-reset").addEventListener("click",()=>{
    for(const el of [dif,...gridFields,...depths]) el.value=el.defaultValue||el.getAttribute("value");
    depths.forEach((el,i)=>{el.value=paper.depths[i];el.dispatchEvent(new Event("input"));});
    mode.value=4; $("figure-full-depth").checked=false; schedulePlots(); scheduleBasis();
  });
  drawPlots();
  drawBasis();
})();




