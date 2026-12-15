'use strict';

(() => {
  const links = [
    ['index.html', 'Overview'],
    ['method.html', 'Method in detail'],
    ['figures.html', 'Paper figures and results'],
    ['local-optical.html', 'Optical potential'],
    ['calibration.html', 'Bayesian lab'],
    ['workflow.html', 'How the code works'],
    ['resources.html', 'Resources'],
  ];
  const current = location.pathname.split('/').pop() || 'index.html';
  const header = document.getElementById('site-nav');
  if (header) {
    header.innerHTML = '<header class="site-header"><div class="shell"><a class="brand" href="index.html"><span class="brand-mark" aria-hidden="true">ψ</span>LROM Scattering</a><nav aria-label="Main navigation"></nav></div></header>';
    const nav = header.querySelector('nav');
    for (const [href, label] of links) {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = label;
      if (current === href) a.setAttribute('aria-current', 'page');
      nav.append(a);
    }
  }
  const footer = document.getElementById('site-footer');
  if (footer) footer.innerHTML = '<footer class="site-footer"><div class="shell"><span>LROM Scattering · Paper companion</span><a href="resources.html">Data and model provenance</a></div></footer>';
})();
