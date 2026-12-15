"use strict";

(() => {
  const publish = state => {
    if (state && parent !== window) parent.postMessage({type: "lrom-method-state", state, total: chalktalk.held().length}, "*");
  };
  document.addEventListener("ct:state", event => publish(event.detail));
  chalktalk.ready.then(() => publish(chalktalk.state()));
  window.addEventListener("message", async event => {
    if (event.source !== parent || event.data?.type !== "lrom-method-control") return;
    await chalktalk.ready;
    const {action, scene} = event.data;
    if (action === "chapter") {
      const first = chalktalk.held().find(step => step.scene === scene);
      if (first) chalktalk.goto(first.scene, first.step);
    } else if (action === "next" || action === "prev") chalktalk[action]();
    else if (action === "state") publish(chalktalk.state());
  });
})();
