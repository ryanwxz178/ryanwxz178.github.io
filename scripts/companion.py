"""Validate upstream archives before extracting the native PhotoCraft bundle.

There is no downloader in Little Workshop. This script runs on packaging hosts.
"""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import shutil
import subprocess
import tarfile
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
ASSETS = json.loads((ROOT / "packaging/photocraft.json").read_text(encoding="utf-8"))


def archive(system, supplied):
    asset = ASSETS[system]
    url = asset["url"]
    if not url.startswith("https://github.com/storytold/photocraft/releases/download/v0.24.6/"):
        raise ValueError("Unapproved PhotoCraft origin")
    path = supplied or ROOT / "out" / url.rsplit("/", 1)[-1]
    path.parent.mkdir(parents=True, exist_ok=True)
    if not supplied and not path.exists():
        partial = path.with_suffix(".part")
        subprocess.run(["curl", "-fsSL", "--proto", "=https", "--proto-redir", "=https",
                        "--retry", "4", "--max-time", "1200", "-o", partial, url], check=True)
        partial.replace(path)
    if path.stat().st_size != asset["bytes"]:
        raise ValueError("PhotoCraft archive size mismatch")
    digest = hashlib.sha256()
    with path.open("rb") as src:
        for part in iter(lambda: src.read(1 << 20), b""):
            digest.update(part)
    if digest.hexdigest() != asset["sha256"]:
        raise ValueError("PhotoCraft digest mismatch")
    print("Verified", system, "PhotoCraft v0.24.6", digest.hexdigest(), flush=True)
    return path.resolve()


def unpack_linux(src, dest):
    with tarfile.open(src, "r:gz") as package:
        for entry in package:
            name = PurePosixPath(entry.name)
            if name.parts[0] != "photocraft-0.24.6-linux-x86_64" or ".." in name.parts:
                raise ValueError("Unexpected path")
            if entry.isdir():
                continue
            if not entry.isfile() or name.parts[1] not in ("bin", "share"):
                raise ValueError(f"Unexpected archive member {entry.name}")
            target = dest / Path(*name.parts[1:])
            target.parent.mkdir(parents=True, exist_ok=True)
            with package.extractfile(entry) as data, target.open("xb") as out:
                shutil.copyfileobj(data, out)
            target.chmod(0o755 if name.parts[1] == "bin" else 0o644)
    for name in ["photocraft", "photocraft-cli"]:
        with (dest / "bin" / name).open("rb") as binary:
            magic = binary.read(4)
        if magic != b"\x7fELF":
            raise ValueError(f"Expected Linux ELF {name}")


def unpack_windows(src, dest):
    names = []
    with zipfile.ZipFile(src) as package:
        for name in sorted(package.namelist()):
            if name == "portable.txt":
                # Keep preferences and crash recovery in the current user's data folder.
                continue
            if any(ch in name for ch in '/\\:$"\n\r') or name in ("", ".", ".."):
                raise ValueError("Unexpected Windows file name")
            with package.open(name) as data, (dest / name).open("xb") as out:
                shutil.copyfileobj(data, out)
            names.append(name)
    if not {"photocraft.exe", "photocraft-cli.exe", "LICENSE-APACHE", "LICENSE-MIT", "NOTICE"}.issubset(names):
        raise ValueError("Incomplete archive")
    # Delete only files belonging to this exact package. Keep user-created files.
    (ROOT / "out/photo-remove.nsh").write_text("".join(
        '  Delete "$INSTDIR\\PhotoCraft\\' + name + '"\n' for name in names), encoding="utf-8")


def unpack_macos(src, dest):
    subprocess.run(["hdiutil", "verify", src], check=True)
    subprocess.run(["xcrun", "stapler", "validate", src], check=True)
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["hdiutil", "attach", "-readonly", "-nobrowse", "-mountpoint", tmp, src], check=True)
        try:
            subprocess.run(["ditto", "--norsrc", Path(tmp) / "PhotoCraft.app", dest], check=True)
        finally:
            subprocess.run(["hdiutil", "detach", tmp], check=True)
    subprocess.run(["codesign", "--verify", "--deep", "--strict", "--all-architectures", dest], check=True)
    subprocess.run(["spctl", "--assess", "--type", "execute", dest], check=True)
    for name in ["PhotoCraft", "photocraft-cli"]:
        binary = dest / "Contents/MacOS" / name
        if set(subprocess.check_output(["lipo", "-archs", binary], text=True).split()) != {"arm64", "x86_64"}:
            raise ValueError(f"Unexpected universal architectures {name}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("system", choices=sorted(ASSETS))
    parser.add_argument("dest", type=Path)
    parser.add_argument("--archive", type=Path)
    args = parser.parse_args()
    src = archive(args.system, args.archive)
    dest = args.dest.resolve()
    dest.mkdir(parents=True, exist_ok=False)
    (ROOT / "out").mkdir(exist_ok=True)
    {"linux": unpack_linux, "windows": unpack_windows, "macos": unpack_macos}[args.system](src, dest)


if __name__ == "__main__":
    main()
