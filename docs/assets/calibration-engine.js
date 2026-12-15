"use strict";

window.LROMCalibration = (() => {
  const matrixFields = [
    "matrices", "vectors", "boundaryReference", "boundaryVectors",
    "derivativeReference", "derivativeVectors", "hMinus", "hPlus", "dhMinus", "dhPlus",
  ];

  function decodeComplex(encoded) {
    if (encoded instanceof Float64Array) return encoded;
    if (typeof Uint8Array.fromBase64 === "function") {
      return new Float64Array(Uint8Array.fromBase64(encoded).buffer);
    }
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i=0; i<binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Float64Array(bytes.buffer);
  }

  function solve(system, solution, n, stride) {
    for (let k = 0; k < n; k++) {
      const col = 2 * k;
      let pivot = k;
      let maximum = 0;
      for (let row = k; row < n; row++) {
        const index = row * stride + col;
        const magnitude = system[index] ** 2 + system[index + 1] ** 2;
        if (magnitude > maximum) {
          maximum = magnitude;
          pivot = row;
        }
      }
      if (maximum < 1e-28) return false;

      const start = k * stride;
      const swap = pivot * stride;
      if (pivot !== k) {
        for (let j = col; j < stride; j++) {
          const old = system[start + j];
          system[start + j] = system[swap + j];
          system[swap + j] = old;
        }
      }
      const ar = system[start + col] / maximum;
      const ai = -system[start + col + 1] / maximum;
      for (let j = k + 1; j < n; j++) {
        const row = j * stride;
        const br = system[row + col];
        const bi = system[row + col + 1];
        const re = br * ar - bi * ai;
        const im = br * ai + bi * ar;
        for (let p = col + 2; p < stride; p += 2) {
          const pr = system[start + p];
          const pi = system[start + p + 1];
          system[row + p] -= re * pr - im * pi;
          system[row + p + 1] -= re * pi + im * pr;
        }
      }
    }

    for (let k = n - 1; k >= 0; k--) {
      const row = k * stride;
      let br = system[row + 2 * n];
      let bi = system[row + 2 * n + 1];
      for (let j = k + 1; j < n; j++) {
        const i = 2 * j;
        br -= system[row + i] * solution[i] - system[row + i + 1] * solution[i + 1];
        bi -= system[row + i] * solution[i + 1] + system[row + i + 1] * solution[i];
      }
      const ar = system[row + 2 * k];
      const ai = system[row + 2 * k + 1];
      const scale = ar * ar + ai * ai;
      solution[2 * k] = (br * ar + bi * ai) / scale;
      solution[2 * k + 1] = (bi * ar - br * ai) / scale;
    }
    return true;
  }

  function makeForward(data, assemble) {
    const n = data.nBasis;
    const channelCount = data.nChannels;
    const waveCount = data.plusIndices.length;
    const pointCount = data.observations.length + data.plotAngles.length;
    const fields = assemble ? matrixFields.slice(2) : matrixFields;
    const source = Object.fromEntries(fields.map(key => [key, decodeComplex(data[key])]));
    const stride = 2 * (n + 1);
    const system = new Float64Array(n * stride);
    const sol = new Float64Array(2 * n);
    const scattered = new Float64Array(2 * channelCount);
    const matrixModeLength = 2 * channelCount * n * n;
    const vectorModeLength = 2 * channelCount * n;
    const factor = 10 / (4 * data.waveNumber ** 2);
    const thetaWeights = Float64Array.from(data.legendre);
    const spinWeights = Float64Array.from(data.associatedLegendre);

    function scatt(channel) {
      let br = source.boundaryReference[2 * channel];
      let bi = source.boundaryReference[2 * channel + 1];
      let dr = source.derivativeReference[2 * channel];
      let di = source.derivativeReference[2 * channel + 1];
      const offset = 2 * channel * n;
      for (let i = 0; i < 2 * n; i += 2) {
        const vr = source.boundaryVectors[offset + i];
        const vi = source.boundaryVectors[offset + i + 1];
        const ur = source.derivativeVectors[offset + i];
        const ui = source.derivativeVectors[offset + i + 1];
        br += sol[i] * vr - sol[i + 1] * vi;
        bi += sol[i] * vi + sol[i + 1] * vr;
        dr += sol[i] * ur - sol[i + 1] * ui;
        di += sol[i] * ui + sol[i + 1] * ur;
      }

      const at = 2 * channel;
      const hm = source.hMinus, hp = source.hPlus;
      const dhm = source.dhMinus, dhp = source.dhPlus;
      const tr = dr * hm[at] - di * hm[at + 1] - dhm[at] * br + dhm[at + 1] * bi;
      const ti = dr * hm[at + 1] + di * hm[at] - dhm[at] * bi - dhm[at + 1] * br;
      const ar = dhp[at] * br - dhp[at + 1] * bi - dr * hp[at] + di * hp[at + 1];
      const ai = dhp[at] * bi + dhp[at + 1] * br - dr * hp[at + 1] - di * hp[at];
      const modulus = ar * ar + ai * ai;
      scattered[at] = (tr * ar + ti * ai) / modulus;
      scattered[at + 1] = (ti * ar - tr * ai) / modulus;
    }

    return function predict(x, y) {
      const {matrices, vectors} = source;
      for (let c = 0; c < channelCount; c++) {
        if (assemble) {
          assemble(c, system, n, stride, x, y);
        } else {
          for (let row = 0; row < n; row++) {
            const matrixOffset = 2 * n * (c * n + row);
            const vectorOffset = 2 * (c * n + row);
            const start = row * stride;
            for (let j = 0; j < 2 * n; j++) {
              const i = matrixOffset + j;
              system[start + j] = matrices[i] + x * matrices[i + matrixModeLength] + y * matrices[i + 2 * matrixModeLength];
            }
            for (let j = 0; j < 2; j++) {
              const i = vectorOffset + j;
              system[start + 2 * n + j] = vectors[i] + x * vectors[i + vectorModeLength] + y * vectors[i + 2 * vectorModeLength];
            }
          }
        }
        if (!solve(system, sol, n, stride)) return null;
        scatt(c);
      }

      const out = new Float64Array(pointCount);
      for (let a = 0; a < pointCount; a++) {
        let ar = 0, ai = 0, br = 0, bi = 0;
        for (let ell = 0; ell < waveCount; ell++) {
          const p = 2 * data.plusIndices[ell];
          const m = 2 * data.minusIndices[ell];
          const pa = thetaWeights[a * waveCount + ell];
          const pb = spinWeights[a * waveCount + ell];
          ar += ((ell + 1) * (scattered[p] - 1) + ell * (scattered[m] - 1)) * pa;
          ai += ((ell + 1) * scattered[p + 1] + ell * scattered[m + 1]) * pa;
          br += (scattered[p] - scattered[m]) * pb;
          bi += (scattered[p + 1] - scattered[m + 1]) * pb;
        }
        out[a] = factor * (ar * ar + ai * ai + br * br + bi * bi);
      }
      return out;
    };
  }

  function makeLikelihood(observations, gamma, compoundMode, tau, tempered, indices) {
    const selected = indices ?? observations.map((_, index) => index);
    const rows = selected.map(index => {
      const [, y, , compound, stat] = observations[index];
      return {
        index,
        logY: Math.log(y),
        compound: 0.3 * Math.abs(compound) / y,
        variance: (stat / y) ** 2 + gamma ** 2,
      };
    });
    let compoundPrecision = 1;
    let normPrecision = 1;
    let cross = 0;
    let logDet = 0;
    for (const row of rows) {
      if (compoundMode === "independent") row.variance += row.compound ** 2;
      if (compoundMode !== "correlated") row.compound = 0;
      row.precision = 1 / row.variance;
      compoundPrecision += row.compound ** 2 * row.precision;
      normPrecision += tau ** 2 * row.precision;
      cross += row.compound * tau * row.precision;
      logDet += Math.log(2 * Math.PI * row.variance);
    }
    const normConditional = normPrecision - cross ** 2 / compoundPrecision;
    logDet += Math.log(compoundPrecision) + Math.log(normConditional);
    const divisor = tempered ? rows.length : 1;

    return function logLikelihood(prediction) {
      if (!prediction) return -Infinity;
      let quadratic = 0;
      let compoundProjection = 0;
      let normProjection = 0;
      for (const {index, logY, compound, precision} of rows) {
        const residual = logY - Math.log(prediction[index]);
        if (!Number.isFinite(residual)) return -Infinity;
        quadratic += residual ** 2 * precision;
        compoundProjection += compound * residual * precision;
        normProjection += tau * residual * precision;
      }
      const normalConditionalProjection = normProjection - cross * compoundProjection / compoundPrecision;
      quadratic -= compoundProjection ** 2 / compoundPrecision;
      quadratic -= normalConditionalProjection ** 2 / normConditional;
      return -0.5 * (quadratic + logDet) / divisor;
    };
  }

  function weightedQuantiles(values, weights, probabilities) {
    const order = Array.from(values.keys()).sort((a, b) => values[a] - values[b]);
    let running = 0;
    let index = 0;
    return probabilities.map(prob => {
      while (running < prob && index < order.length) running += weights[order[index++]];
      return values[order[Math.max(0, index - 1)]];
    });
  }

  function posterior(grid, likelihood, priorSd) {
    const logWeights = grid.map(({x, y, prediction, weight}, index) =>
      likelihood(prediction, index) - .5 * (x * x + y * y) / (priorSd * priorSd) + Math.log(weight));
    const peak = Math.max(...logWeights);
    if (!Number.isFinite(peak)) throw new Error("No finite posterior mass on the grid.");
    const weights = logWeights.map(log => Math.exp(log - peak));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    return weights.map(weight => weight / total);
  }

  function resample(weights, count, seed) {
    const cdf = new Float64Array(weights.length);
    cdf[0] = weights[0];
    for (let i = 1; i < cdf.length; i++) cdf[i] = cdf[i - 1] + weights[i];
    cdf[cdf.length - 1] = 1;
    let randomState = seed >>> 0;
    return Array.from({length: count}, () => {
      randomState = (Math.imul(1664525, randomState) + 1013904223) >>> 0;
      const u = (randomState + .5) / 4294967296;
      let low = 0, high = cdf.length - 1;
      while (low < high) {
        const middle = (low + high) >>> 1;
        if (u < cdf[middle]) high = middle;
        else low = middle + 1;
      }
      return low;
    });
  }

  return {decodeComplex, makeForward, makeLikelihood, posterior, resample, weightedQuantiles};
})();

