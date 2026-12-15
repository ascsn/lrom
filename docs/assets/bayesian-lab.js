"use strict";

(() => {
  const $ = key => document.getElementById("lab-" + key);
  const kin = LROMKinematics, kd = LROMGlobalKD, fit = LROMOnlineFit, angles = kin.angles;
  const defaults = [0,3,6];
  const names = ["Vᵥ","Rᵥ","aᵥ","Wᵥ","Rᵥⁱ","aᵥⁱ","Wᴅ","Rᴅ","aᴅ","Vₛₒ","Rₛₒ","aₛₒ","Wₛₒ","Rₛₒⁱ","aₛₒⁱ"];
  const color = "#8dccf5";
  let active, record, current = [], observations = [], runId = 0, saved = [], lastState, latestPlot;
  const picker = kin.picker($("kinematics"), match);
  const checks = kd.localLabels.map(([name],i)=>{
    const label=document.createElement("label"), box=document.createElement("input");
    box.type="checkbox"; box.value=i; box.checked=defaults.includes(i);
    label.append(box,name); $("params").append(label); return box;
  });

  function match(next, chosen) {
    const [a,z,e]=next;
    const choices=kin.records.filter(row=>row.mass===a&&row.z===z&&row.energy>=5&&row.energy<=30);
    const candidate=chosen ?? choices.find(row=>row.energy===e)?.id;
    current=next;
    $("data").replaceChildren(new Option("Generate synthetic KD data",""),...choices.map(row=>new Option(row.energy+" MeV · EXFOR "+row.accession,row.id)));
    $("data").value=candidate ?? "";
    makeData();
  }
  function makeData() {
    cancel();
    const [a,z,e]=current;
    record=kin.records.find(row=>row.id===$("data").value);
    $("noise-control").hidden=Boolean(record);
    active=kin.supported(current)?kd.forKinematics(a,z,e):null;
    if(!active){
      observations=[];
      $("points").replaceChildren();
      $("summary").textContent="Local calibration is available for N = 10–126, Z = 12–83 and 5–30 MeV.";
      clearPreview();
      $("run").disabled=true;
      return;
    }
    const reference=active.local(LROMGlobalKDData.coefficients);
    if(record) observations=record.points.map(([theta,value,error])=>[theta,value,error,true]);
    else {
      const rand=fit.random(+$("seed").value), fraction=+$("noise").value/100;
      const curve=active.curve(reference);
      observations=curve ? angles.flatMap((theta,i)=>theta>=10&&theta<=170&&i%3===0 && Number.isFinite(curve[i]) && curve[i]>0
        ? [[theta,Math.max(.05*curve[i],curve[i]*(1+fraction*fit.gaussian(rand))),curve[i]*fraction,true]] : []) : [];
    }
    $("summary").textContent=(record?"Measured, compound-subtracted · EXFOR "+record.accession:"Synthetic · "+$("noise").value+"% noise around the standard KD prediction")+
      " · "+observations.length+" observations";
    $("points").replaceChildren(...observations.map(([theta,value,error],i)=>{
      const row=document.createElement("tr");
      for(const [j,item] of [true,theta,value,error].entries()){
        const cell=row.insertCell();
        if(j===1){cell.textContent=item.toFixed(2);continue;}
        const input=document.createElement("input");
        input.setAttribute("aria-label",["Include","Angle","Cross section","Uncertainty"][j]+" at "+theta+" degrees");
        if(j===0){input.type="checkbox";input.checked=item;}
        else {input.type="number";input.min="0";input.step="any";input.value=item.toPrecision(7);}
        input.addEventListener("change",()=>{
          if(j!==0&&!(+input.value>0)){input.value=observations[i][j-1];return;}
          observations[i][j===0?3:j-1]=j===0?input.checked:+input.value;
          clearPreview();
        });
        cell.append(input);
      }
      return row;
    }));
    clearPreview();
    if (!observations.length) $("status").textContent="The emulator did not return usable synthetic data at these kinematics.";
  }
  function cancel() {
    ++runId; $("run").disabled=false; $("stop").hidden=true;
  }
  function clearPreview() {
    cancel(); saved=[]; lastState=null; $("export").disabled=true; $("continue").hidden=true;
    $("corner").replaceChildren();
    $("trace").replaceChildren(); $("status").textContent=""; $("rate").textContent="";
    latestPlot=null; drawCalibration();
  }
  function drawCalibration(){
    const show=$("band-toggle"), {rows,samples,reference,discrepancy}=latestPlot??{};
    const available=discrepancy>0&&samples?.length>0;
    $("band-control").hidden=!available;
    $("band-note").hidden=!available||!show.checked;
    fit.draw($("curve"),angles,rows??observations.filter(row=>row[3]),samples?[{samples,color}]:[],reference,
      undefined,available&&show.checked?discrepancy:0);
  }
  $("band-toggle").addEventListener("change",drawCalibration);
  function trace() {
    const option=$("trace-parameter").selectedOptions[0];
    if(lastState&&option&&$("trace").getBoundingClientRect().width>0)
      fit.traces($("trace"),lastState.trace,+option.value,option.text,lastState.burn);
  }
  async function run(resume=false) {
    cancel();
    const ticket=runId, rows=observations.filter(row=>row[3]&&row[1]>0&&row[2]>0);
    const indices=checks.filter(box=>box.checked).map(box=>+box.value);
    if(!active || rows.length<2 || !indices.length || !$("length").value || !$("length").checkValidity() || !$("walkers").value || !$("walkers").checkValidity() || ($("discrepancy").checked && !$("delta").checkValidity())){
      $("status").textContent="Include at least two observations, choose parameters, and check the walker and discrepancy settings.";return;
    }
    const model=kd.forKinematics(...current,rows,angles), potential=model.local(LROMGlobalKDData.coefficients);
    const center=indices.map(i=>potential[i]);
    const widths=indices.map(i=>Math.max(i%3===0?.04:.004,Math.abs(potential[i])*LROMGlobalKDData.localHalfWidths[i]));
    const bounds=center.map((value,i)=>[indices[i]%3===0?value-widths[i]:Math.max(.001,value-widths[i]),value+widths[i]]);
    const reference={curve:model.curve(potential)};
    const coordinates=indices.map(i=>names[i]), prior=+$("prior").value;
    const divisor=$("temper").checked?rows.length:1;
    const family=$("likelihood").value, errorModel=$("discrepancy").checked?"log":"linear";
    const discrepancy=errorModel==="log"?+$("delta").value:0;
    const checkpoint=resume?lastState?.checkpoint:null;
    if(!resume) { lastState=null; $("trace-parameter").replaceChildren(...coordinates.map((name,i)=>new Option(name,i))); }
    $("run").disabled=true; $("stop").hidden=false; $("continue").hidden=true; $("export").disabled=true; saved=[];
    try {
      await fit.run(model,rows,angles,{center,widths,bounds,indices,potential,divisor,prior,family,errorModel,discrepancy,
        sweeps:+$("length").value,pace:() => +$("pace").value,walkers:+$("walkers").value,resume:checkpoint},{
        aborted:()=>ticket!==runId,update:state=>{
          if(ticket!==runId)return;
          const {samples,walkers,step,sweeps,acceptance,done}=state;
          lastState=state; trace();
          $("rate").textContent=fit.rate(state);
          latestPlot={rows,samples,reference,discrepancy}; drawCalibration();
          fit.corner($("corner"),coordinates,bounds,samples.length?samples:walkers,record?null:center);
          $("status").textContent=(done?"Finished":samples.length?"Sampling":"Warm-up")+" · "+step+"/"+sweeps+" sweeps · "+samples.length+
            " retained states · "+Math.round(acceptance*100)+"% accepted"+fit.convergence(state);
          if(samples.length){saved={samples,indices,coordinates,rows:[...rows],potential,divisor,bounds,prior,family,errorModel,discrepancy,
            diagnostics:{walkers:walkers.length,sweeps:step,seconds:state.elapsed,likelihood_evaluations:state.evaluations},
            current:[...current],dataset:record?.id??"synthetic"};$("export").disabled=false;}
        }});
    } catch(error) { if(ticket===runId)$("status").textContent=error.message; }
    finally { if(ticket===runId){$("run").disabled=false;$("stop").hidden=true;$("continue").hidden=!lastState;} }
  }
  $("run").addEventListener("click",()=>run());
  $("continue").addEventListener("click",()=>run(true));
  $("stop").addEventListener("click",()=>{cancel();$("continue").hidden=!lastState;$("status").textContent="Stopped · "+(saved.samples?.length??0)+" retained states";});
  $("trace-parameter").addEventListener("change",trace);
  $("trace").closest("details").addEventListener("toggle",trace);
  $("enlarge").addEventListener("click",()=>{
    const large=$("corner-panel").classList.toggle("corner-expanded");
    $("enlarge").setAttribute("aria-pressed",large); $("enlarge").textContent=large?"Restore corner plot size":"Enlarge corner plot";
  });
  $("data").addEventListener("change",()=>{
    const choice=kin.records.find(row=>row.id===$("data").value);
    if(choice){picker.set(choice.mass,choice.z,choice.energy,false);match(picker.state(),choice.id);}
    else makeData();
  });
  for(const id of ["noise","seed"]) $(id).addEventListener("change",()=>{if(!$("data").value&&$("noise").checkValidity()&&$("seed").checkValidity()) makeData();});
  for(const id of ["likelihood","prior","params","walkers","temper","discrepancy","delta"]) $(id).addEventListener("change",()=>{
    $("delta-control").hidden=!$("discrepancy").checked; clearPreview();
  });
  $("export").addEventListener("click",()=>{
    const {samples,coordinates,indices,rows,potential,divisor,bounds,prior,current,dataset,family,errorModel,discrepancy,diagnostics}=saved;
    const payload={dataset,isotope:kin.label(current[0],current[1]),energy_MeV:current[2],divisor,
      measurements:rows.map(row=>row.slice(0,3)),reference_potential:potential,
      parameter_indices:indices,parameter_labels:coordinates,parameter_bounds:bounds,prior_width_fraction:prior,
      likelihood:{family,error_model:errorModel,discrepancy},diagnostics,samples:samples.map(row=>row.parameters)};
    const url=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:"application/json"}));
    const link=document.createElement("a");link.href=url;link.download="local-optical-posterior.json";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  const startWithSynthetic = new URLSearchParams(location.search).get("data") === "synthetic";
  match(picker.state(),startWithSynthetic ? "" : kin.initialRecord?.id);
})();




