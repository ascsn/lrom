"use strict";

(() => {
  const $=id=>document.getElementById(id);
  const models=LROM_FIGURE_STUDIES.models;
  const depthColors=["#a49bfa","#8ba9f4","#df92b1","#f1ae76","#f6d56e"];
  const methodNames={lrom:"LROM",galerkin:"Galerkin",1:"Linear",2:"Quadratic",3:"Cubic",4:"Quartic",gp:"Gaussian process"};
  const methodColors={lrom:"#8dccf5",galerkin:"#edab7c",1:"#9fd9c5",2:"#b9a7fa",3:"#f29eba",4:"#e8ce79",gp:"#b9cf89"};
  const styles={lrom:"",galerkin:"6 4",1:"2 3",2:"2 3",3:"2 3",4:"2 3",gp:"2 3"};
  const depths=$("coordinate-depth"), range=$("coordinate-radius"), modes=$("paper-mode");
  const extension=$("coordinate-model"), extras=$("coordinate-baselines");
  const subs="₁₂₃₄₅₆₇₈";
  let extrasShown, activeModel, frame;
  const surface=LROMCoordinateSurface.create(selectPoint);
  if(models[4].series.gp) extras.append(new Option("Gaussian process","gp"));

  const sweep=LROM_FIGURE_COORDINATE_SWEEP, decoded=new Map();
  const referenceDiffuseness=.6718;
  function atSlice(count,depth){
    const key=[count,depth].join(",");
    if(activeModel?.key===key)return activeModel.model;
    const base=models[count], grid=sweep[count];
    if(!decoded.has(count))decoded.set(count,LROMCalibration.decodeComplex(grid.values));
    const values=decoded.get(count);
    const radiusIndices=base.radii.map(radius=>grid.radii.indexOf(radius));
    const surfaceIndices=base.meshR.map(radius=>grid.radii.indexOf(radius));
    const methods=["ls","lrom","galerkin"];
    function curves(v,method,indices){
      const depthIndex=grid.depths.indexOf(v);
      const start=depthIndex*grid.radii.length;
      return indices.map(i=>{
        const offset=((start+i)*methods.length+method)*count;
        return values.subarray(offset,offset+count);
      });
    }
    const displayDepths=[...new Set([...base.depths,depth])].sort((a,b)=>a-b);
    const meshV=[...new Set([...grid.depths.filter(Number.isInteger),depth])].sort((a,b)=>a-b);
    const series=Object.fromEntries(Object.entries(base.series).map(([method,rows])=>{
      const methodIndex=methods.indexOf(method);
      return [method,displayDepths.map(v=>{
        const original=base.depths.indexOf(v);
        if(methodIndex>=0) {
          if(original>=0)return rows[original];
          return curves(v,methodIndex,radiusIndices);
        }
        if(original>=0)return rows[original];
        const right=base.depths.findIndex(x=>x>v), weight=(v-base.depths[right-1])/(base.depths[right]-base.depths[right-1]);
        return rows[right-1].map((row,i)=>row.map((value,m)=>value+(rows[right][i][m]-value)*weight));
      })];
    }));
    const model={...base,depths:displayDepths,series,leastSquares:series.ls,meshV,
      surface:meshV.map(v=>curves(v,1,surfaceIndices)),galerkinSurface:meshV.map(v=>curves(v,2,surfaceIndices))};
    activeModel={key,model};
    return model;
  }

  function colorOfDepth(depth){
    const position=(depth-35)/5, index=Math.min(depthColors.length-2,Math.floor(position)), u=position-index;
    const start=depthColors[index].slice(1).match(/../g).map(x=>parseInt(x,16));
    const end=depthColors[index+1].slice(1).match(/../g).map(x=>parseInt(x,16));
    return "rgb("+start.map((x,i)=>Math.round(x+u*(end[i]-x))).join(",")+")";
  }

  function selectPoint(depth,index){
    depths.value=depth;
    range.value=index;
    draw();
  }
  function modelChanged(){
    const count=+extension.value, index=Math.min(count-1,+(modes.value || 3));
    modes.replaceChildren(...Array.from({length:count},(_,i)=>new Option("a"+subs[i],i)));
    modes.value=index;
    draw();
  }
  function legend(root, entries){
    root.replaceChildren(...entries.map(([label,color,style])=>{
      const item=document.createElement("span"), swatch=document.createElement("i");
      item.style.color=color;swatch.className=style;item.append(swatch,label);return item;
    }));
  }
  function scientific(value, digits) {
    if (value === 0) return "0";
    const [mantissa, exponent] = value.toExponential(digits - 1).split("e");
    const power = String(Number(exponent)).replace(/[-0-9]/g,
      char => "⁻⁰¹²³⁴⁵⁶⁷⁸⁹"["-0123456789".indexOf(char)]);
    return mantissa.replace("-", "−") + " × 10" + power;
  }

  function drawValues(methods, model, depthIndex, index, mode){
    const table=$("coordinate-values"), head=$("coordinate-head");
    head.replaceChildren(...["At selected radius","Least squares",...methods.map(key=>methodNames[key])].map((name,i)=>{
      const th=document.createElement("th");th.scope="col";th.textContent=name;if(i)th.className="num";return th;
    }));
    const ref=model.leastSquares[depthIndex][index][mode];
    const values=methods.map(key=>model.series[key][depthIndex][index][mode]);
    table.replaceChildren();
    for(const [name,cells] of [["Coordinate",[ref,...values].map(x=>scientific(x,6))],
      ["Absolute error",["—",...values.map(x=>scientific(Math.abs(x-ref),3))]]]){
      const row=table.insertRow(), th=document.createElement("th");
      th.scope="row";th.textContent=name;row.append(th);
      for(const item of cells){const cell=row.insertCell();cell.textContent=item;cell.className="num";}
    }
  }
  function errorSummary(model,methods){
    const regions=["Inside both bounds","Radius extrapolation","Depth extrapolation","Both extrapolated"];
    const maximum=Math.max(...methods.flatMap(key=>model.errors[key]));
    const text=(number)=>number<.001?scientific(number,3)+"%":number.toPrecision(3)+"%";
    $("coordinate-metrics").replaceChildren(...regions.map((region,i)=>{
      const group=document.createElement("section"), heading=document.createElement("h4");
      heading.textContent=region;group.append(heading);
      for(const key of methods){
        const row=document.createElement("div"), label=document.createElement("span");
        const bar=document.createElement("span"), fill=document.createElement("i"), number=document.createElement("strong");
        row.className="paper-metric";bar.className="paper-meter";bar.setAttribute("aria-hidden","true");
        label.textContent=methodNames[key];number.textContent=text(model.errors[key][i]);
        fill.style.width=(100*model.errors[key][i]/maximum)+"%";fill.style.background=methodColors[key];
        bar.append(fill);row.append(label,bar,number);group.append(row);
      }
      return group;
    }));
  }
  function draw(){
    const count=+extension.value, depth=+depths.value, width=referenceDiffuseness, mode=+modes.value;
    const model=atSlice(count,depth);
    const slice=model.depths.indexOf(depth), index=+range.value;
    const radius=model.radii[index], keys=["lrom","galerkin"];
    if(extras.value)keys.push(extras.value);
    $("coordinate-depth-current").value=depth+" MeV";
    depths.setAttribute("aria-valuetext",depth+" MeV");
    $("coordinate-radius-current").value=radius.toFixed(3)+" fm";
    range.setAttribute("aria-valuetext",radius.toFixed(3)+" femtometers");
    $("coordinate-training").textContent=depth+" MeV · "+radius.toFixed(3)+" fm · "+width.toFixed(4)+" fm diffuseness · "+
      (radius<3.8||radius>4.2 ? (depth<40||depth>50?"radius and depth extrapolation":"radius extrapolation")
        : depth<40||depth>50?"depth extrapolation":"inside radius and depth bounds");
    $("coordinate-model-note").textContent=count===4
      ?"Paper model · four modes, 15 snapshots."
      :"Extended model · eight modes, 35 snapshots over the same training bounds.";
    const rank=model.ranks[extras.value];
    $("coordinate-baseline-note").textContent=rank
      ? "Total-degree polynomial fit. Design rank "+rank[0]+" of "+rank[1]+(rank[0]<rank[1]?" · minimum-norm coefficients.":".")
      : extras.value==="gp"?"scikit-learn Gaussian process with an optimized radial-basis kernel.":"";
    surface.draw(model,mode,depth,index,+$("coordinate-markers").value);
    const companion=count===4&&(mode===0||mode===3);
    $("paper-coordinate-panels").classList.toggle("paired",companion);
    $("coordinate-other-card").hidden=$("error-other-card").hidden=!companion;
    $("coordinate-heading-main").textContent="Coordinate a"+subs[mode];
    $("error-heading-main").textContent="Absolute error in a"+subs[mode];
    plotCoordinates(model,keys,mode,slice,index,"coordinate-plot","error-plot");
    if(companion){
      const other=mode===0?3:0;
      $("coordinate-heading-other").textContent="Coordinate a"+subs[other];
      $("error-heading-other").textContent="Absolute error in a"+subs[other];
      $("paper-coordinate-panels").classList.toggle("main-first",mode===0);
      plotCoordinates(model,keys,other,slice,index,"coordinate-other","error-other");
    }

    legend($("coordinate-depth-legend"),model.depths.map(v=>[v+" MeV",colorOfDepth(v),""]));
    legend($("coordinate-method-legend"),[["Least-squares projection","#e9edf6","dot"],
      ...keys.map(key=>[methodNames[key],"#d3dff0",key==="lrom"?"":key==="galerkin"?"dashed":"dotted"])]);
    if(extras.value && (width!==referenceDiffuseness||!models[count].depths.includes(depth))) $("coordinate-baseline-note").textContent += " Baselines use the paper diffuseness, with interpolation between the five benchmark depths.";
    if(extrasShown!==count+":"+extras.value){errorSummary(model,keys);extrasShown=count+":"+extras.value;}
    drawValues(keys,model,slice,index,mode);
  }
  function plotCoordinates(model,keys,mode,slice,index,coordinateId,errorId){
    const radius=model.radii[index],coord="a"+subs[mode];
    const x=[model.radii[0],model.radii.at(-1)];
    const chart={x,xLabel:"Radius Rᵥ [fm]",zones:[[x[0],3.8],[4.2,x[1]]],
      xTicks:[3.4,3.6,3.8,4,4.2,4.4,4.6].map(value=>[value,value.toFixed(1)]),guides:[{value:radius}]};
    const series=(errors=false)=>keys.flatMap(key=>model.depths.map((v,j)=>({
      color:colorOfDepth(v),dash:styles[key],opacity:j===slice?1:.57,width:j===slice?2.6:1.45,
      points:model.radii.map((r,i)=>{
        const predicted=model.series[key][j][i][mode], reference=model.leastSquares[j][i][mode];
        const error=Math.abs(predicted-reference);
        return [r,errors?(error>0?Math.log10(error):NaN):predicted];
      }),
    }))).sort((a,b)=>a.opacity-b.opacity);
    const predictions=series(), projection=model.leastSquares.flatMap((row,j)=>row.map(coords=>coords[mode]));
    const shown=[...projection,...predictions.flatMap(line=>line.points.map(([,y])=>y))];
    const min=Math.min(...shown), max=Math.max(...shown), pad=Math.max((max-min)*.07,1e-8);
    const markers=LROMCoordinateSurface.markerIndices(model.radii.length,+$("coordinate-markers").value);
    const dots=model.depths.flatMap((v,j)=>model.radii.flatMap((r,i)=>{
      const active=i===index&&j===slice;
      return markers.has(i)||active?[{x:r,y:model.leastSquares[j][i][mode],color:colorOfDepth(v),
        size:active?4.7:2.5,open:true,opacity:j===slice?1:.70,depth:v,index:i,
        label:"Least squares · "+v+" MeV · "+r.toFixed(3)+" fm"}]:[];
    }));
    CompanionPlot.draw($(coordinateId),{...chart,y:[min-pad,max+pad],yLabel:"Coordinate "+coord,
      series:predictions,dots,onPoint:point=>selectPoint(point.depth,point.index)});
    const residuals=series(true);
    const highest=Math.max(-1,Math.ceil(Math.max(...residuals.flatMap(line=>line.points.flatMap(([,y])=>Number.isFinite(y)?[y]:[])))));
    const lowest=model.trainingCount===35?-9:mode===0?-4:-6;
    const exponent=value=>"10"+String(value).replace(/[-0-9]/g,c=>"⁻⁰¹²³⁴⁵⁶⁷⁸⁹"["-0123456789".indexOf(c)]);
    const yTicks=Array.from({length:highest-lowest+1},(_,i)=>i+lowest).filter(value=>(value-lowest)%2===0||value===highest).map(value=>[value,exponent(value)]);
    CompanionPlot.draw($(errorId),{...chart,y:[lowest,highest],yLabel:"Absolute error |Δ"+coord+"|",series:residuals,yTicks});
  }
  extension.addEventListener("input",modelChanged);
  for(const input of [modes,depths,range,extras,$("coordinate-markers")])input.addEventListener("input",()=>{
    if(!frame) frame=requestAnimationFrame(()=>{frame=null;draw();});
  });
  modelChanged();
})();





