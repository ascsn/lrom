# Publishing this repository

This document records the original archive's packaging plan. For the
updated three-window manuscript release, use
[MANUSCRIPT_RELEASE.md](MANUSCRIPT_RELEASE.md).

This folder is the public repository. It holds the `lrom` Python package (MIT
license), tests, examples, the paper workflow, and the companion website in
`docs/`. GitHub Pages serves `docs/` through `.github/workflows/pages.yml` at
the custom domain `lrom.ascsn.net`.

The trained-model download and the archived posterior draws are not in the
repository. They are files of a GitHub release, tag `v1.0.0`:

- `lrom-global-neutron.zip`, the trained model (151,451,126 bytes);
- 221 posterior-draw files, one per measurement (`kyle_<…>.csv.gz`), which
  the Figures and Local optical pages link to;
- `corpus-draws-all.zip` with all 221 draw files, and `SHA256SUMS`.

The website only links to these files and never loads them in the page, so
GitHub's release download addresses (which send no CORS headers) are fine.
Everything the page does load, including the Explorer data, stays in the
repository: 258 files, 98 MB. The largest is 17.5 MB
(`docs/assets/global-kd-data.js`), so Git LFS is not needed.

Steps 1 to 5 publish everything, in this order.

## 1. Create the repository

On GitHub, create an empty public repository `ascsn/lrom` (no README, license
or .gitignore, since this tree has its own).

## 2. Restore the large files

Run `python tools/restore_large_files.py --from …` before the first commit.
This folder was sent without the largest files, because the companion-site
folder "LROM Scattering Companion" already holds them:

```sh
python tools/restore_large_files.py --from "/path/to/LROM Scattering Companion"
```

The script needs Python 3.11 or later and nothing outside the standard
library. It does two things:

- It copies eight data files that the website loads (the three Explorer
  windows, the Global KD data and four others) into `docs/assets/`, converting
  Windows line endings to LF where the companion copy has them. These are
  committed.
- It builds `release-assets/`, the 224 release files listed above. The model
  ZIP is rebuilt from the companion folder's copy with the three corrected
  files in `tools/model_zip_patch/`. `release-assets/` is in `.gitignore` and
  is never committed.

It checks all 232 files against `tools/large_files.sha256` and ends with
"all 232 match tools/large_files.sha256". If a file is missing or differs, it
stops with an error that names the file. The companion folder must be the
original one. The script refuses a model download that is not the one this
build started from.

If it reports that the rebuilt ZIP "has the right contents but different
bytes", the Python in use has a different zlib (zlib-ng, for example). Run it
with a python.org or Linux distribution Python instead.

## 3. Commit and push

From this folder:

```sh
git init -b main
git add -A
git commit -m "Initial public release"
git remote add origin https://github.com/ascsn/lrom.git
git push -u origin main
```

The push uploads about 70 MB. Check that the two checks on the push passed:
"Tests" (pytest and two examples on Python 3.11 and 3.12) and "Website links"
(an offline check of every internal link and anchor in `docs/`, the
addresses below, and the release links). Neither needs `release-assets/`.

`.github/dependabot.yml` checks monthly for newer versions of the GitHub
Actions used by the workflows and opens a pull request for each.

## 4. Turn on GitHub Pages and the custom domain

1. In the repository, open Settings > Pages and set Source to "GitHub
   Actions".
2. Open the Actions tab, select "Deploy website" and click "Run workflow"
   (the run triggered by the first push fails if Pages was not yet enabled).
3. In the DNS for `ascsn.net`, add a CNAME record: name `lrom`, value
   `ascsn.github.io`.
4. In Settings > Pages, enter `lrom.ascsn.net` under Custom domain, then
   Save. GitHub then checks the DNS record; a new record can take up to a day
   to be visible.
5. When GitHub has issued the certificate for the domain, tick "Enforce
   HTTPS" on the same page.

`docs/CNAME` already contains `lrom.ascsn.net`. GitHub ignores that file for
sites deployed by Actions, so step 4 is still needed. The file keeps the
setting on record in the repository.

## 5. Publish the release

With the GitHub CLI installed and signed in (`gh auth login`), run:

```sh
tools/publish_release.sh
```

It reads the repository and the tag from `docs/assets/site-config.js`, runs
`python3 tools/restore_large_files.py --check`, and stops without publishing
if any file in `release-assets/` is missing, extra or has the wrong SHA-256.
Then it runs `gh release create v1.0.0 release-assets/* --repo ascsn/lrom`
with the notes in `tools/release_notes.md`. Until this step is done, the
website's model and draw download links return 404.

## 6. Check the hosted site and the release

These need the real host and cannot be checked from a local copy:

- Open `https://lrom.ascsn.net/` in a signed-out browser. Open each of the 13
  workflow cards on "How the code works" and follow their links.
- On Resources, click "Download trained LROM". Check the file's SHA-256
  against the one shown under the button, unzip it, run
  `python -m pip install -r requirements.txt` in the extracted folder, then
  `python explorer_emulator.py --self-test`; it should print "All sampler
  parity fixtures reproduced."
- On Figures (paper cross sections) and on Local optical, download the draws
  for one measurement each and check them against `SHA256SUMS` in the release.
- Check by hand the publisher links that refuse scripted requests: the IOP
  and APS journal links and the IAEA EXFOR API links returned 403 to curl.
- Confirm that `https://speedingup.ascsn.net/`, the full chalk talk linked
  from the Method page, is live.

## 7. Replace the opening animation

The home page still opens with the four-scene story in `docs/assets/story.js`.
Its replacement is a separate job; swap the file and its markup in
`docs/index.html` when the new animation is approved.

## 8. Refresh Figure 4 when the new calibration is adopted

The Figure 4 data are the archived calibration results, labelled "archived
posterior" or "archived global fit" on the Figures, Data, Explorer and home
pages, with 180 training and 41 held-out distributions and 512 draws. When the
manuscript adopts the new calibration run, change these together:
`docs/assets/posterior-parameters.csv`, `docs/assets/data-posterior-1…5.csv.gz`,
the per-measurement draw files of the release, `docs/assets/data-predictions.js`,
`docs/assets/data-corpus-predictions.js`, `docs/assets/calibration-cases.js`,
the Figure 4 default cases and train/held-out labels in `docs/figures.html`,
the "180/41" and "512 draws" text, `paper/README.md`, and the pinned hashes in
`paper/calibration/_archive/inputs.json`. Then check that every draw ID in the
curve files matches a row of `posterior-parameters.csv`.

At the same time:

- Replace the paragraph "How to read the posterior overlays" in
  `docs/figures.html`. It describes the archived bands: normalization
  conditioned on the observations for fitted records, and measurement-noise
  and compound-elastic terms left out of the plotted intervals. It must match
  the paper's interval definition for the new run.
- Publish the new draw files as a new release with a new tag (for example
  `v1.1.0`), set `releaseTag` in `docs/assets/site-config.js` to it, and
  update the release entries in `tools/large_files.sha256`. Leave `v1.0.0` in
  place so that existing links keep working.
- Add the download location of the Figure 4 reproduction and posterior
  archives to `paper/README.md`, which currently says only that they are
  distributed separately.
- Add the arXiv number to `CITATION.cff` (which gives the paper's status as
  in preparation) and to README.md once the paper is out.

## Addresses and the release tag

The code lives at `https://github.com/ascsn/lrom`, the site at
`https://lrom.ascsn.net/`, and the release files under
`https://github.com/ascsn/lrom/releases/download/v1.0.0/`. They are written
in these places; change them together if an address or the tag changes:

| File | What it holds |
| --- | --- |
| `docs/assets/site-config.js` | `repoUrl`, `siteUrl` and `releaseTag`; every website link to the repository or a release file is built from these |
| `docs/CNAME` | the site's host name, `lrom.ascsn.net` |
| `README.md` | the three links under the first paragraph, the workflow image link, and the `git clone` command |
| `CITATION.cff` | `repository-code` and `url` |
| `pyproject.toml` | `[project.urls]` |
| `docs/assets/workflow/reference/README.md.html` | the site's preview of README.md, which shows the same addresses as text; update it whenever README.md changes |
| `docs/resources.html` | the model ZIP's size and SHA-256 under the download button |

The site itself uses relative links only, so it works at the domain root and
under a subpath. The "Website links" workflow fails if README.md,
CITATION.cff, pyproject.toml or `docs/CNAME` disagree with `site-config.js`,
if `releaseTag` is not a version tag, if a release link in a page's HTML
names a file that `tools/large_files.sha256` does not list, or if any site file
still points at the old in-site copies of the model or the draws.

## Regenerating site files from the source

- `docs/assets/workflow/workflow-curves.js` is written by
  `python docs/code/build_workflow_curves.py --points … --posterior … --explorer …`
  (run from the repository root with the `paper` extra; the three inputs come
  from the separate Figure 4 archives).
- The pages under `docs/assets/workflow/reference/` are HTML previews of the
  source files that the workflow cards link to. When a previewed source file
  changes, update its preview page as well.
