"""Restore the large website files and build the release files from the companion-site folder.

The repository archive is sent without its largest files, because the authors
already have them in the "LROM Scattering Companion" folder. From that folder
this script

* copies the large data files that the website loads in the page (the Explorer
  windows, the Global KD data and a few others) into docs/assets/, converting
  Windows line endings (CRLF) to LF where the companion copy has them;
* builds release-assets/ (not committed), the files of the GitHub release:
  - lrom-global-neutron.zip, the trained-model download, rebuilt from the
    companion copy with the three files in tools/model_zip_patch/;
  - the 221 posterior-draw files, one per measurement (kyle_<...>.csv.gz);
  - corpus-draws-all.zip, all 221 draw files in one ZIP;
  - SHA256SUMS for the files above.

Every file written is checked against tools/large_files.sha256.

Usage (Python 3.11 or later, standard library only):

    python tools/restore_large_files.py --from "/path/to/LROM Scattering Companion"
    python tools/restore_large_files.py --check    # verify only, write nothing

Exits with status 1 and names the file if anything is missing or does not
match. Running it again on a restored tree changes nothing.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import io
import json
import re
import struct
import sys
import zipfile
import zlib
from pathlib import Path

TOOLS = Path(__file__).resolve().parent
REPO = TOOLS.parent
HASHES = TOOLS / "large_files.sha256"
PATCH = TOOLS / "model_zip_patch"
RELEASE = "release-assets"
MODEL_ZIP = "lrom-global-neutron.zip"
BULK_ZIP = "corpus-draws-all.zip"
SUMS = "SHA256SUMS"
COMPANION_MODEL = "downloads/global-lrom"
COMPANION_DRAWS = "assets/corpus-draws"
PART_RE = re.compile(r'window\.LROMDownloadPart="([A-Za-z0-9+/=]*)";\s*')
COUNT_RE = re.compile(r"window\.LROMDownloadParts\s*=\s*(\d+)\s*;")
# Fixed entry time and permissions in corpus-draws-all.zip, so the ZIP is the same on every machine.
BULK_TIME = (2026, 12, 14, 0, 0, 0)
BULK_ATTR = 0o100644 << 16


class RestoreError(Exception):
    pass


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def read_hashes() -> dict[str, str]:
    expected = {}
    for line in HASHES.read_text(encoding="utf-8").splitlines():
        if line.strip() and not line.startswith("#"):
            digest, rel = line.split(maxsplit=1)
            expected[rel.lstrip("*")] = digest
    return expected


def write_if_changed(path: Path, data: bytes) -> bool:
    if path.is_file() and path.read_bytes() == data:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".restore-tmp")
    tmp.write_bytes(data)
    tmp.replace(path)
    return True


def read_companion(source: Path, rel: str, digest: str) -> tuple[bytes, bool]:
    """Return the companion file's bytes (CRLF converted if that makes it match) and whether it was converted."""
    src = source / rel
    if not src.is_file():
        raise RestoreError(f"{rel}: not found in the companion folder (looked for {src})")
    data = src.read_bytes()
    if sha256(data) == digest:
        return data, False
    data = data.replace(b"\r\n", b"\n")
    if sha256(data) == digest:
        return data, True
    raise RestoreError(f"{rel}: the companion copy differs from this build's file")


def read_model_parts(source: Path) -> bytes:
    folder = source / COMPANION_MODEL
    manifest = folder / "manifest.js"
    if not manifest.is_file():
        raise RestoreError(f"{COMPANION_MODEL}/manifest.js: not found in the companion folder")
    match = COUNT_RE.search(manifest.read_text(encoding="utf-8"))
    if not match:
        raise RestoreError(f"{manifest}: cannot read the number of parts")
    chunks = []
    for i in range(int(match.group(1))):
        part = folder / f"part-{i}.js"
        if not part.is_file():
            raise RestoreError(f"{COMPANION_MODEL}/part-{i}.js: not found in the companion folder")
        m = PART_RE.fullmatch(part.read_text(encoding="utf-8"))
        if not m:
            raise RestoreError(f"{part}: not in the expected format")
        chunks.append(base64.b64decode(m.group(1)))
    return b"".join(chunks)


def dos_time(date_time: tuple[int, ...]) -> tuple[int, int]:
    y, mo, d, h, mi, s = date_time
    return (h << 11) | (mi << 5) | (s // 2), ((y - 1980) << 9) | (mo << 5) | d


def build_zip(entries: list[tuple[str, bytes, tuple[int, ...], int, int]], deflate: bool) -> bytes:
    """Write a ZIP with no extra fields: deflate level 9, or stored (no compression).

    entries: (name, data, date_time, create_system, external_attr) in archive order.
    """
    method = 8 if deflate else 0
    out = io.BytesIO()
    central = []
    for name, data, date_time, create_system, external_attr in entries:
        raw_name = name.encode("ascii")
        if deflate:
            comp = zlib.compressobj(9, zlib.DEFLATED, -15)
            packed = comp.compress(data) + comp.flush()
        else:
            packed = data
        crc = zlib.crc32(data)
        t, d = dos_time(date_time)
        offset = out.tell()
        out.write(struct.pack("<IHHHHHIIIHH", 0x04034B50, 20, 0, method, t, d, crc,
                              len(packed), len(data), len(raw_name), 0))
        out.write(raw_name)
        out.write(packed)
        central.append(struct.pack("<IBBHHHHHIIIHHHHHII", 0x02014B50, 20, create_system,
                                   20, 0, method, t, d, crc, len(packed), len(data), len(raw_name),
                                   0, 0, 0, 0, external_attr, offset) + raw_name)
    start = out.tell()
    for entry in central:
        out.write(entry)
    size = out.tell() - start
    out.write(struct.pack("<IHHHHIIH", 0x06054B50, 0, 0, len(central), len(central), size, start, 0))
    return out.getvalue()


def build_model_zip(source: Path) -> bytes:
    spec = json.loads((PATCH / "model_zip.json").read_text(encoding="utf-8"))
    raw = read_model_parts(source)
    if sha256(raw) != spec["source_zip_sha256"]:
        raise RestoreError(f"{COMPANION_MODEL}: the companion folder's model ZIP is not the one this build "
                           f"started from (sha256 {sha256(raw)}, expected {spec['source_zip_sha256']})")
    old = zipfile.ZipFile(io.BytesIO(raw))
    if [i.filename for i in old.infolist()] != list(spec["members"]):
        raise RestoreError(f"{COMPANION_MODEL}: the model ZIP's member list differs from this build")
    entries = []
    for info in old.infolist():
        patched = PATCH / info.filename
        data = patched.read_bytes() if patched.is_file() else old.read(info.filename)
        if sha256(data) != spec["members"][info.filename]:
            raise RestoreError(f"{MODEL_ZIP}: member {info.filename} does not match this build")
        entries.append((info.filename, data, info.date_time, info.create_system, info.external_attr))
    new = build_zip(entries, deflate=True)
    if sha256(new) != spec["zip_sha256"]:
        # Every file inside the ZIP is right (checked above), so the compressor differs.
        raise RestoreError(
            f"{RELEASE}/{MODEL_ZIP}: the rebuilt ZIP has the right contents but different bytes "
            f"({len(new)} bytes, sha256 {sha256(new)}; this build has {spec['zip_bytes']} bytes, "
            f"sha256 {spec['zip_sha256']}). This Python's zlib compresses differently (zlib-ng, for "
            f"example). Run the script with a python.org or Linux distribution Python.")
    return new


def build_release(source: Path, expected: dict[str, str]) -> dict[str, bytes]:
    files = {}
    draws = sorted(rel.removeprefix(RELEASE + "/") for rel in expected
                   if rel.startswith(RELEASE + "/") and rel.endswith(".csv.gz"))
    for name in draws:
        data, _ = read_companion(source, f"{COMPANION_DRAWS}/{name}", expected[f"{RELEASE}/{name}"])
        files[name] = data
    files[BULK_ZIP] = build_zip([(f"corpus-draws/{name}", files[name], BULK_TIME, 3, BULK_ATTR)
                                 for name in draws], deflate=False)
    files[MODEL_ZIP] = build_model_zip(source)
    names = sorted(files)
    files[SUMS] = "".join(f"{sha256(files[n])}  {n}\n" for n in names).encode("ascii")
    for name, data in files.items():
        if sha256(data) != expected.get(f"{RELEASE}/{name}"):
            raise RestoreError(f"{RELEASE}/{name}: does not match tools/large_files.sha256")
    return files


def check(expected: dict[str, str]) -> list[str]:
    problems = []
    for rel, digest in expected.items():
        path = REPO / rel
        if not path.is_file():
            problems.append(f"{rel}: missing")
        elif sha256(path.read_bytes()) != digest:
            problems.append(f"{rel}: does not match tools/large_files.sha256")
    release = REPO / RELEASE
    if release.is_dir():
        for path in sorted(release.iterdir()):
            if f"{RELEASE}/{path.name}" not in expected:
                problems.append(f"{RELEASE}/{path.name}: not a release file (remove it)")
    return problems


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--from", dest="source", type=Path,
                       help='the companion-site folder ("LROM Scattering Companion")')
    group.add_argument("--check", action="store_true",
                       help="only check docs/ and release-assets/ against tools/large_files.sha256")
    args = parser.parse_args(argv)
    expected = read_hashes()
    if args.check:
        problems = check(expected)
        for line in problems:
            print(f"error: {line}", file=sys.stderr)
        if not problems:
            print(f"All {len(expected)} files match tools/large_files.sha256.")
        return 1 if problems else 0

    source = args.source.expanduser().resolve()
    if not (source / "index.html").is_file():
        print(f"error: {source} does not look like the companion-site folder (no index.html)", file=sys.stderr)
        return 1
    written = 0
    try:
        for rel, digest in expected.items():
            if rel.startswith("docs/"):
                data, converted = read_companion(source, rel.removeprefix("docs/"), digest)
                if write_if_changed(REPO / rel, data):
                    written += 1
                    print(f"restored: {rel}" + (" (CRLF to LF)" if converted else ""))
        release = build_release(source, expected)
        for name, data in release.items():
            written += write_if_changed(REPO / RELEASE / name, data)
        print(f"built: {RELEASE}/ with {MODEL_ZIP}, {BULK_ZIP}, {SUMS} and "
              f"{sum(n.endswith('.csv.gz') for n in release)} draw files")
        problems = check(expected)
        if problems:
            raise RestoreError(problems[0])
    except RestoreError as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    print(f"{written} files written; all {len(expected)} match tools/large_files.sha256.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
