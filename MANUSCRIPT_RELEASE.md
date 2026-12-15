# Publish the manuscript companion

This staging folder contains the site and the separate GitHub release files.
It uses the first completed three-window pocoMC posterior from the
[pinned manuscript handoff](https://github.com/ascsn/LROM-Data/tree/32f1b459aa12567f6a018013c46f84b011861c53/results/2026-12-14-three-window-isotope-paper-comparison).
The earlier distribution counts and restore procedure in Kyle's original
release guide describe his archived package.

1. From this folder, run `python tools/restore_large_files.py --check` and
   `python .github/scripts/check_links.py`.
2. Confirm the intended destination is `ascsn/lrom` and inspect its existing
   branches and releases with the signed-in account. Commit the source tree
   and `docs/` to the intended branch. The bundled deployment workflow runs
   on `main`. Git excludes the local `release-assets/` folder.
3. In the repository's Settings → Pages, select **GitHub Actions**.
   Run **Deploy website**. Set the Pages custom domain to
   `lrom.ascsn.net`, then configure the `lrom` DNS CNAME at the domain
   provider to point to `ascsn.github.io`. Enable HTTPS when available.
4. Upload the verified contents of `release-assets/` as a GitHub release.
   `tools/publish_release.sh` uses the tag configured in
   `docs/assets/site-config.js`. The staging copy uses `v1.0.0` for its
   first public release. If the signed-in check finds an existing release
   with that tag, select a fresh tag in both the site and release.
5. Open the hosted site and its downloads signed out. Check the trained
   model, full weighted posterior, an individual curve, and the bulk archive.

The manuscript posterior contains 29,641 weighted draws. The 512 website
cross-section draws use a documented midpoint systematic resample. The
featured Figure 4 bands use the quantiles exported by Tower. The calibration
and held-out cohorts contain 180 and 40 distributions, respectively.
