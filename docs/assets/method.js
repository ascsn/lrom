"use strict";

(() => {
  const $ = id => document.getElementById("method-" + id);
  const chapters = [
    ["pathways_v2", "Full and reduced-order models", "The full and reduced calculations predict the same observable using different wavefunction representations."],
    ["rbm_wave", "Reduced basis", "Vary the potential to generate a family of wavefunctions, then build a compact basis for that family."],
    ["challenges", "What makes reduction difficult?", "The operator, the geometry of the solution family, and access to equations all affect the construction."],
    ["implicit", "Reduced equation", "Projection gives a small linear system. LROM retains the structure and learns its entries."],
    ["depth", "Varying the potential", "Potential predictors describe the change from the reference case."],
    ["residual", "Learning the weights", "Holding the target coordinates fixed gives a linear least-squares problem for the weights."],
  ];
  const frame = $("frame"), deck = $("deck");
  const go = (action, scene) => frame.contentWindow.postMessage({type: "lrom-method-control", action, scene}, "*");
  const buttons = chapters.map(([id, title]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = title;
    button.addEventListener("click", () => go("chapter", id));
    $("chapters").append(button);
    return button;
  });
  window.addEventListener("message", event => {
    if (event.source !== frame.contentWindow || event.data?.type !== "lrom-method-state") return;
    const {state, total} = event.data;
    const index = chapters.findIndex(([id]) => id === state.scene);
    if (index < 0) return;
    $("title").textContent = chapters[index][1];
    $("caption").textContent = chapters[index][2];
    $("step").textContent = state.held ? `Step ${state.held} of ${total}` : "";
    $("prev").disabled = state.held <= 1;
    $("next").disabled = state.held >= total && !state.playing;
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", i === index));
  });
  frame.addEventListener("load", () => go("state"));
  $("prev").addEventListener("click", () => go("prev"));
  $("next").addEventListener("click", () => go("next"));
  deck.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    go(event.key === "ArrowRight" ? "next" : "prev");
  });
  $("fullscreen").addEventListener("click", async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (deck.classList.contains("story-expanded")) deck.classList.remove("story-expanded");
    else {
      try { await deck.requestFullscreen(); }
      catch { deck.classList.add("story-expanded"); }
    }
  });
  document.addEventListener("fullscreenchange", () => {
    $("fullscreen").textContent = document.fullscreenElement ? "Exit full screen" : "Present full screen";
  });
  go("state");
})();
