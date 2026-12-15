"use strict";

window.LROMExplorerWindows = [];
window.LROMExplorerEmulator = (() => {
  const data = window.LROMExplorerData;
  const windowBase = document.currentScript.src;
  const chart = new Map(data.chart.map(row => [row[0]+","+row[1],row]));
  const loading = [];
  const cached = [];
  const boundaryKeys = ["boundaryReference","boundaryVectors","derivativeReference","derivativeVectors",
    "hMinus","hPlus","dhMinus","dhPlus"];

  function loadWindow(index) {
    if (!loading[index]) {
      loading[index] = new Promise((resolve,reject) => {
        const script = document.createElement("script");
        script.src = new URL("explorer-window-"+data.model+"-"+index+".js",windowBase).href;
        script.onload = () => {
          script.remove();
          try {
            const model = window.LROMExplorerWindows[index];
            const {decodeComplex} = window.LROMCalibration;
            for (const key of boundaryKeys) model[key] = decodeComplex(model[key]);
            for (const key of ["potentialReference","matrices","vectors"]) {
              model.group[key] = decodeComplex(model.group[key]);
            }
            resolve(model);
          } catch {
            reject(new Error("The Explorer could not read model window "+(index+1)+". Extract the complete bundle again."));
          }
        };
        script.onerror = () => reject(new Error("Model window "+(index+1)+" is missing. Extract the whole folder before opening the Explorer."));
        document.head.append(script);
      }).catch(error => {
        loading[index] = null;
        throw error;
      });
    }
    return loading[index];
  }

  function windowIndex(energy) {
    const next = data.edges.findIndex(edge => edge > energy);
    return next < 0 ? data.edges.length - 2 : next - 1;
  }

  async function solveWindow(index, controls, omega, signal) {
    const model = await loadWindow(index);
    signal?.throwIfAborted();
    const key = [data.model, ...controls].join(",");
    if (cached[index]?.key !== key) {
      const [a,,energy] = controls;
      const factor = a/(a+1), comEnergy = factor*energy;
      const waveNumber = Math.sqrt(2*data.amu*factor*comEnergy)/data.hbarC;
      const {group,...boundary} = model;
      const forward = window.LROMGlobalKD.createPackedForward({
        ...boundary, waveNumber, observations:[], plotAngles:data.angles,
        legendre:data.legendre, associatedLegendre:data.associatedLegendre,
      },group,{comEnergy,controls});
      cached[index] = {key,forward};
    }
    return cached[index].forward.predict(omega);
  }

  async function predict({Z:z,N:n,energy_mev:energy,optical_parameters:optical}, signal) {
    signal?.throwIfAborted();
    if (!Number.isInteger(z)||!Number.isInteger(n)||!Number.isFinite(energy))
      throw new Error("Use integer Z and N and a numeric neutron lab energy.");
    const nucleus = chart.get(n+","+z);
    if (!nucleus) throw new Error("This isotope is outside the bundled chart.");
    if (energy<data.edges[0]||energy>data.edges.at(-1))
      throw new Error("Neutron lab energy must be between 5 and 100 MeV.");
    if (optical !== undefined && (!optical || typeof optical!=="object" || Array.isArray(optical)
        || Object.keys(optical).some(name=>!data.keys.includes(name))))
      throw new Error("Use the local KD parameter names for optical edits.");

    const A = z+n, controls = [A,z,energy];
    const defaults = window.LROMGlobalKD.local(data.kdCoefficients,controls);
    const parameters = Object.fromEntries(data.keys.map((name,i)=>[name,optical?.[name]??defaults[i]]));
    if (Object.values(parameters).some(value=>!Number.isFinite(value))
        || data.geometryKeys.some(name=>parameters[name]<=0))
      throw new Error("Optical parameters must be finite with positive radii and diffusenesses.");

    const omega = data.keys.map(name => parameters[name]);
    const index = windowIndex(energy);
    const dsigma = await solveWindow(index, controls, omega, signal);
    if (!dsigma || dsigma.some(value => !Number.isFinite(value) || value < 0))
      throw new Error("The reduced equation did not give a finite cross section.");
    return {A,Z:z,N:n,isotope:nucleus[2]+"-"+A,energy_mev:energy,angles_cm_deg:data.angles,
      dsigma_mb_sr:Array.from(dsigma),optical_parameters:parameters,mass_extrapolated:nucleus[3],
      model:data.model,energy_window:index+1};
  }
  return {predict,chart:data.chart,keys:data.keys,model:data.model};
})();


