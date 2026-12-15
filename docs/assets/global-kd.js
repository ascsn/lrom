'use strict';

window.LROMGlobalKD = (() => {
  const data = window.LROMGlobalKDData;
  const decoded = new WeakMap();
  const localLabels = [
    ['Real volume depth', 'MeV'], ['Real volume radius', 'fm'], ['Real volume diffuseness', 'fm'],
    ['Imaginary volume depth', 'MeV'], ['Imaginary volume radius', 'fm'], ['Imaginary volume diffuseness', 'fm'],
    ['Surface absorption depth', 'MeV'], ['Surface radius', 'fm'], ['Surface diffuseness', 'fm'],
    ['Real spin–orbit depth', 'MeV'], ['Real spin–orbit radius', 'fm'], ['Real spin–orbit diffuseness', 'fm'],
    ['Imaginary spin–orbit depth', 'MeV'], ['Imaginary spin–orbit radius', 'fm'], ['Imaginary spin–orbit diffuseness', 'fm'],
  ];

  function local(b, [a, z, energy]) {
    const delta = (a - 2 * z) / a;
    const offset = energy - (b[0] + b[1] * a);
    const e2 = offset ** 2;
    const aThird = Math.cbrt(a);
    const vv = (b[2] - b[3] * delta - b[4] * a) *
      (1 - (b[5] - b[6] * a) * offset + (b[7] - b[8] * a) * e2 - b[9] * offset ** 3);
    const rv = b[10] * aThird - b[11];
    const av = b[12] - b[13] * a;
    const wv = (b[14] + b[15] * a) * e2 / (e2 + (b[16] + b[17] * a) ** 2);
    const d2 = b[20] + b[21] / (1 + Math.exp((a - b[22]) / b[23]));
    const wd = (b[18] - b[19] * delta) * e2 / (e2 + b[24] ** 2) * Math.exp(-d2 * offset);
    const rd = (b[25] - b[26] * aThird) * aThird;
    const ad = b[27] - b[28] * a;
    const vso = (b[29] + b[30] * a) * Math.exp(-b[31] * offset);
    const rso = b[32] * aThird - b[33];
    const aso = b[34];
    const wso = b[35] * e2 / (e2 + b[36] ** 2);
    return [vv, rv, av, wv, rv, av, wd, rd, ad, vso, rso, aso, wso, rso, aso];
  }

  function create(caseData, entry = data.cases[caseData.id]) {
    return createPackedForward(caseData, data.groups[entry.group], entry);
  }

  function createPackedForward(caseData, packed, entry) {
    if (!decoded.has(packed)) {
      const {decodeComplex} = window.LROMCalibration;
      decoded.set(packed, {
        ...packed,
        potentialReference: decodeComplex(packed.potentialReference),
        matrices: decodeComplex(packed.matrices),
        vectors: decodeComplex(packed.vectors),
      });
    }
    const group = decoded.get(packed);
    const featureCount = group.featureScales[0].length;
    const selectedCount = group.selectedS[0].length;
    const radii = group.selectedS.map(row => row.map(s => s / caseData.waveNumber));
    const ws = (r, radius, diffuseness) => 1 / (1 + Math.exp((r - radius) / diffuseness));
    const wsPrime = (f, width) => -f * (1 - f) / width;
    const assemble = (channel, system, n, stride, omega) => {
      const [vv, rv, av, wv, rwv, awv, wd, rd, ad, vso, rso, aso, wso, rwso, awso] = omega;
      system.fill(0);
      for (let row = 0; row < n; row++) system[row * stride + 2 * row] = 1;
      for (let j = 0; j < featureCount; j++) {
        let re = 0, im = 0;
        const scale = group.featureScales[channel][j];
        if (j < selectedCount) {
          const r = radii[channel][j];
          const v = ws(r, rv, av), w = ws(r, rwv, awv);
          const s = wsPrime(ws(r, rd, ad), ad);
          const so = wsPrime(ws(r, rso, aso), aso);
          const iso = wsPrime(ws(r, rwso, awso), awso);
          const spin = 2 * group.spins[channel] / r;
          const reference = 2 * (channel * selectedCount + j);
          re = ((-vv * v + spin * vso * so) / entry.comEnergy - group.potentialReference[reference]) / scale;
          im = ((-wv * w + 4 * ad * wd * s + spin * wso * iso) / entry.comEnergy - group.potentialReference[reference + 1]) / scale;
        } else {
          const index = j - selectedCount;
          re = (entry.controls[index] - group.controlsReference[channel][index]) / scale;
        }
        const operator = (channel * featureCount + j) * n;
        for (let row = 0; row < n; row++) {
          const start = row * stride;
          const from = 2 * (operator + row) * n;
          for (let col = 0; col < 2 * n; col += 2) {
            const mr = group.matrices[from + col], mi = group.matrices[from + col + 1];
            system[start + col] += re * mr - im * mi;
            system[start + col + 1] += re * mi + im * mr;
          }
          const vr = group.vectors[2 * (operator + row)], vi = group.vectors[2 * (operator + row) + 1];
          system[start + 2 * n] += re * vr - im * vi;
          system[start + 2 * n + 1] += re * vi + im * vr;
        }
      }
    };
    const predict = window.LROMCalibration.makeForward(caseData, assemble);
    return {
      local: coefficients => local(coefficients, entry.controls),
      predict,
      curve: omega => predict(omega)?.slice(caseData.observations.length),
      fractional(reference) {
        const n = caseData.nBasis, stride = 2 * (n + 1), length = n * stride;
        const bases = Array.from({length: caseData.nChannels}, (_, channel) => {
          const scaled = column => {
            const potential = [...reference];
            if (column >= 0) potential[column] *= 2;
            const packed = new Float64Array(length);
            assemble(channel, packed, n, stride, potential);
            return packed;
          };
          const base = scaled(-1);
          return [base, scaled(0).map((value, i) => value - base[i]), scaled(6).map((value, i) => value - base[i])];
        });
        return window.LROMCalibration.makeForward(caseData, (channel, system, size, width, x, y) => {
          const [base, volume, surface] = bases[channel];
          for (let i = 0; i < length; i++) system[i] = base[i] + x * volume[i] + y * surface[i];
        });
      },
    };
  }

  function forKinematics(a, z, energy, observations = [], plotAngles = Array.from({length: 91}, (_, i) => i * 2), checkpoint) {
    if (!(energy >= 5 && energy <= 30)) throw new RangeError('The general neutron checkpoints cover 5–30 MeV.');
    const group = checkpoint ?? (energy <= 12 ? 'low_energy' : 'mid_energy');
    const referenceId = Object.keys(data.cases).find(id => data.cases[id].group === group);
    const template = window.LROMCalibrationCases.find(entry => entry.id === referenceId);
    const massFraction = a / (a + 1);
    const comEnergy = massFraction * energy;
    const waveNumber = Math.sqrt(2 * 931.49410242 * massFraction * comEnergy) / 197.3269804;
    const legendre = [], associatedLegendre = [];
    const max = template.plusIndices.length - 1;
    for (const angle of [...observations.map(point => point[0]), ...plotAngles]) {
      const x = Math.cos(angle * Math.PI / 180);
      let old = 1, next = x, oldAssociated = 0, nextAssociated = -Math.sqrt(Math.max(0, 1 - x * x));
      legendre.push(old, next);
      associatedLegendre.push(oldAssociated, nextAssociated);
      for (let ell = 2; ell <= max; ell++) {
        [old, next] = [next, ((2 * ell - 1) * x * next - (ell - 1) * old) / ell];
        [oldAssociated, nextAssociated] = [nextAssociated, ((2 * ell - 1) * x * nextAssociated - ell * oldAssociated) / (ell - 1)];
        legendre.push(next);
        associatedLegendre.push(nextAssociated);
      }
    }
    const scattering = {...template, observations, plotAngles, waveNumber, legendre, associatedLegendre};
    return create(scattering, {group, comEnergy, controls: [a, z, energy]});
  }

  return {create, createPackedForward, forKinematics, local, localLabels};
})();


