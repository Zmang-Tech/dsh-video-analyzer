#!/usr/bin/env python3
"""Build the uploadable DSH plugin zip with POSIX paths and regular-file modes.

Windows' Compress-Archive writes backslash entry names, which DSH rejects as
unsafe paths. This builder always writes `/` names, explicit directory entries,
and Unix mode bits, matching the zips produced on Linux CI.
"""

import json
import os
import time
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VERSION = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
FOLDER = f"dsh-video-analyzer-{VERSION}"
OUTPUT = ROOT / "dist" / f"dsh-video-analyzer-v{VERSION}.zip"

ROOT_FILES = [
    "index.js",
    "client.mjs",
    "cordis.patch.yml",
    "icon.svg",
    "package.json",
    "README.md",
    "README.zh-CN.md",
    "CHANGELOG.md",
    "LICENSE",
    "NOTICE",
]
ROOT_DIRS = ["lib", "locale", "docs"]


def add_directory(archive: zipfile.ZipFile, source: Path, arcname: str) -> None:
    info = zipfile.ZipInfo.from_file(source, arcname + "/")
    info.create_system = 3
    info.external_attr = (0o40755 << 16) | 0x10
    archive.writestr(info, b"")


def add_file(archive: zipfile.ZipFile, source: Path, arcname: str) -> None:
    info = zipfile.ZipInfo.from_file(source, arcname)
    info.create_system = 3
    info.compress_type = zipfile.ZIP_DEFLATED
    info.external_attr = 0o100644 << 16
    archive.writestr(info, source.read_bytes())


def validate(archive_path: Path) -> None:
    with zipfile.ZipFile(archive_path) as archive:
        infos = archive.infolist()
        names = {info.filename for info in infos}
        for info in infos:
            name = info.filename
            assert "\\" not in name, f"backslash entry: {name}"
            assert not name.startswith("/"), f"absolute entry: {name}"
            assert ".." not in name.split("/"), f"parent entry: {name}"
            kind = (info.external_attr >> 16) & 0o170000
            assert kind in (0o100000, 0o040000), f"not a regular file or directory: {name} (mode {oct(kind)})"
        assert f"{FOLDER}/package.json" in names, "package.json missing"
        assert f"{FOLDER}/index.js" in names, "index.js missing"
        assert f"{FOLDER}/client.mjs" in names, "client.mjs missing"
        assert f"{FOLDER}/cordis.patch.yml" in names, "cordis.patch.yml missing"
        print(f"validated {len(infos)} entries: POSIX paths, regular files, package root {FOLDER}/")


def main() -> None:
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    if OUTPUT.exists():
        OUTPUT.unlink()
    with zipfile.ZipFile(OUTPUT, "w", zipfile.ZIP_DEFLATED) as archive:
        root_info = zipfile.ZipInfo(FOLDER + "/", time.localtime()[:6])
        root_info.create_system = 3
        root_info.external_attr = (0o40755 << 16) | 0x10
        archive.writestr(root_info, b"")
        for name in ROOT_FILES:
            add_file(archive, ROOT / name, f"{FOLDER}/{name}")
        for directory in ROOT_DIRS:
            base = ROOT / directory
            for current, dirnames, filenames in os.walk(base):
                dirnames.sort()
                current_path = Path(current)
                relative = current_path.relative_to(ROOT).as_posix()
                arc_dir = f"{FOLDER}/{relative}"
                if relative != directory:
                    add_directory(archive, current_path, arc_dir)
                for filename in sorted(filenames):
                    add_file(archive, current_path / filename, f"{arc_dir}/{filename}")
    print(f"wrote {OUTPUT} ({OUTPUT.stat().st_size} bytes)")
    validate(OUTPUT)


if __name__ == "__main__":
    main()
