#!/usr/bin/env bash
# Publish release-assets/ as the GitHub release named by releaseTag in docs/assets/site-config.js.
# Run after `python tools/restore_large_files.py --from ...` and after the first push.
# Needs the GitHub CLI (gh), signed in with `gh auth login`.
set -euo pipefail
cd "$(dirname "$0")/.."

config=docs/assets/site-config.js
tag=$(sed -n 's/^ *releaseTag: *"\([^"]*\)".*/\1/p' "$config")
repo_url=$(sed -n 's/^ *repoUrl: *"\([^"]*\)".*/\1/p' "$config")
repo=${repo_url#https://github.com/}
if [ -z "$tag" ] || [ -z "$repo" ] || [ "$repo" = "$repo_url" ]; then
  echo "error: cannot read repoUrl and releaseTag from $config" >&2
  exit 1
fi

if ! "${PYTHON:-python3}" tools/restore_large_files.py --check; then
  echo "error: release-assets/ does not match tools/large_files.sha256; nothing was published" >&2
  exit 1
fi
command -v gh >/dev/null || { echo "error: the GitHub CLI (gh) is not installed" >&2; exit 1; }

gh release create "$tag" release-assets/* --repo "$repo" \
  --title "LROM $tag: trained model and posterior draws" \
  --notes-file tools/release_notes.md
echo "Published https://github.com/$repo/releases/tag/$tag"
