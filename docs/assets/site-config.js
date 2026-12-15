"use strict";

// Public addresses of this release. If the repository or the Pages site moves,
// change these values; every page link marked data-config-href follows them.
// releaseTag names the GitHub release that holds the model ZIP and the posterior
// draws (tools/publish_release.sh reads it from here).
window.LROM_SITE_CONFIG = {
  repoUrl: "https://github.com/ascsn/lrom",
  siteUrl: "https://lrom.ascsn.net/",
  releaseTag: "v1.0.0",
};

// Release files are plain download links only: GitHub sends no CORS headers for
// them, so no page may fetch or script-load a release file.
(() => {
  const config = window.LROM_SITE_CONFIG;
  const repo = config.repoUrl.replace(/\/$/, "");
  config.releasePage = `${repo}/releases/tag/${config.releaseTag}`;
  config.releaseDownload = `${repo}/releases/download/${config.releaseTag}`;
  config.releaseAsset = name => `${config.releaseDownload}/${encodeURIComponent(name)}`;
})();

// <a data-config-href="repoUrl" data-config-path="tree/main/src">…</a>
// gets href = repoUrl + "/" + path (or the bare URL when no path is given).
(() => {
  const config = window.LROM_SITE_CONFIG;
  for (const link of document.querySelectorAll("a[data-config-href]")) {
    const base = config[link.dataset.configHref];
    if (!base) continue;
    const path = link.dataset.configPath || "";
    link.href = path ? base.replace(/\/$/, "") + "/" + path.replace(/^\//, "") : base;
  }
})();
