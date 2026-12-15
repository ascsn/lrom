"""Offline link check for the website in docs/.

Checks, without network access:
  * every href/src in every HTML page that points inside the site resolves to a file,
    and every #fragment resolves to an id or name in the target page;
  * every page path quoted in assets/workflow/workflow-content.js exists;
  * the repository and site URLs in README.md, CITATION.cff and pyproject.toml, and docs/CNAME,
    match docs/assets/site-config.js;
  * releaseTag in site-config.js is a version tag, every link to a release file names a file
    listed under release-assets/ in tools/large_files.sha256, and no site file still points at
    the old in-site copies of the release files (assets/corpus-draws/, downloads/global-lrom/).
External links (http, https, mailto) are listed by count but not fetched.

Usage: python .github/scripts/check_links.py [repo_root]
"""
import html.parser
import re
import sys
import urllib.parse
from pathlib import Path

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
DOCS = ROOT / "docs"


class Page(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links, self.ids, self.release_links = [], set(), []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        for key in ("id", "name"):
            if attrs.get(key):
                self.ids.add(attrs[key])
        for key in ("href", "src"):
            if attrs.get(key) is not None and not (tag == "a" and "data-config-href" in attrs):
                self.links.append(attrs[key])
        if attrs.get("data-config-href") == "releaseDownload":
            self.release_links.append(attrs.get("data-config-path") or "")


def parse(path, cache={}):
    if path not in cache:
        page = Page()
        page.feed(path.read_text(encoding="utf-8", errors="replace"))
        cache[path] = page
    return cache[path]


def check_target(source, href, errors):
    url = urllib.parse.urlsplit(href)
    if url.scheme or href.startswith("//"):
        return "external"
    if href.startswith(("javascript:", "data:", "blob:")) or href == "":
        return "skip"
    if url.path.startswith("/"):
        errors.append(f"{source.relative_to(ROOT)}: root-absolute link {href!r} breaks under a subpath")
        return "bad"
    target = (source.parent / urllib.parse.unquote(url.path)).resolve() if url.path else source
    if target.is_dir():
        target = target / "index.html"
    if DOCS not in target.parents and target != DOCS:
        errors.append(f"{source.relative_to(ROOT)}: {href!r} leaves docs/")
        return "bad"
    if not target.exists():
        errors.append(f"{source.relative_to(ROOT)}: missing {href!r}")
        return "bad"
    if url.fragment and target.suffix == ".html":
        if urllib.parse.unquote(url.fragment) not in parse(target).ids:
            errors.append(f"{source.relative_to(ROOT)}: missing anchor {href!r}")
            return "bad"
    return "ok"


def main():
    errors, counts = [], {}
    for page in sorted(DOCS.rglob("*.html")):
        for href in parse(page).links:
            kind = check_target(page, href, errors)
            counts[kind] = counts.get(kind, 0) + 1

    workflow = DOCS / "workflow.html"
    content = (DOCS / "assets/workflow/workflow-content.js").read_text(encoding="utf-8")
    for href in sorted(set(re.findall(r'"(assets/[^"]+?\.(?:html|png|json)(?:#[^"]*)?)"', content))):
        kind = check_target(workflow, href, errors)
        counts[kind] = counts.get(kind, 0) + 1

    config = (DOCS / "assets/site-config.js").read_text(encoding="utf-8")
    repo = re.search(r'repoUrl:\s*"([^"]+)"', config).group(1)
    site = re.search(r'siteUrl:\s*"([^"]+)"', config).group(1)
    site_host = urllib.parse.urlsplit(site).netloc
    cname = DOCS / "CNAME"
    if cname.exists() and cname.read_text(encoding="utf-8").strip() != site_host:
        errors.append(f"docs/CNAME ({cname.read_text().strip()}) differs from the siteUrl host ({site_host})")
    for name in ("README.md", "CITATION.cff", "pyproject.toml"):
        text = (ROOT / name).read_text(encoding="utf-8")
        if site not in text:
            errors.append(f"{name}: does not mention the site URL {site}")
        for url in re.findall(r"https://github\.com/[\w.-]+/[\w.-]+", text):
            if url.rstrip(".").removesuffix(".git") != repo:
                errors.append(f"{name}: repository URL {url} differs from site-config.js ({repo})")
        for url in re.findall(r"https://[\w.-]+\.github\.io/?[\w./-]*", text):
            errors.append(f"{name}: {url} is a github.io address; the site is configured as {site}")

    tag = re.search(r'releaseTag:\s*"([^"]+)"', config)
    if not tag or not re.fullmatch(r"v\d+\.\d+\.\d+", tag.group(1)):
        errors.append("docs/assets/site-config.js: releaseTag is missing or not of the form v1.2.3")
    hashes = (ROOT / "tools/large_files.sha256").read_text(encoding="utf-8")
    release_files = set(re.findall(r"\s release-assets/(\S+)", hashes))
    for page in sorted(DOCS.rglob("*.html")):
        for name in parse(page).release_links:
            if name not in release_files:
                errors.append(f"{page.relative_to(ROOT)}: release link {name!r} is not a release file")
    for path in sorted(DOCS.rglob("*")):
        if path.suffix in (".html", ".js", ".css", ".json") and path.is_file():
            text = path.read_text(encoding="utf-8", errors="replace")
            for old in ("assets/corpus-draws/", "downloads/global-lrom/"):
                if old in text:
                    errors.append(f"{path.relative_to(ROOT)}: still refers to {old}; that file is a release file now")

    print(f"internal links ok: {counts.get('ok', 0)}, external (not fetched): {counts.get('external', 0)}, "
          f"broken: {len(errors)}")
    for line in errors:
        print("  " + line)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
