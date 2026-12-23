"""Exercise a desktop window on a real display or the runner's software display."""
import argparse
import json
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import zlib


def check_editor(exe, work):
    if sys.platform == "darwin":
        cli = exe.parents[1] / "Helpers/PhotoCraft.app/Contents/MacOS/photocraft-cli"
    elif sys.platform == "win32":
        cli = exe.parent / "PhotoCraft/photocraft-cli.exe"
    else:
        cli = exe.parents[1] / "lib/little-workshop/photocraft/bin/photocraft-cli"
    version = subprocess.check_output([cli, "--version"], text=True, timeout=45)
    if "0.24.6" not in version:
        raise RuntimeError(version)

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    original = work / "测试.png"
    psd = work / "layers.psd"
    png = work / "export.png"
    original.write_bytes(b"\x89PNG\r\n\x1a\n" +
                         chunk(b"IHDR", struct.pack(">IIBBBBB", 48, 32, 8, 2, 0, 0, 0)) +
                         chunk(b"IDAT", zlib.compress((b"\0" + b"\xe8\x55\x1b" * 48) * 32)) +
                         chunk(b"IEND", b""))
    for src, dst in [(original, psd), (psd, png)]:
        subprocess.run([cli, "convert", src, dst], check=True, timeout=90, cwd=work)
    if psd.read_bytes()[:4] != b"8BPS" or struct.unpack(">II", png.read_bytes()[16:24]) != (48, 32):
        raise RuntimeError("Invalid PSD or PNG")
    print("PhotoCraft PNG -> PSD -> PNG round trip verified", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("app", type=Path)
    parser.add_argument("--binary-only", action="store_true")
    args = parser.parse_args()
    exe = args.app.resolve()
    with tempfile.TemporaryDirectory(prefix="little-workshop-") as scratch:
        work = Path(scratch)
        report = work / "ui.json"
        result = subprocess.run([exe, "--self-test", report], cwd=work, timeout=150)
        if result.returncode != 0 or not report.is_file():
            raise RuntimeError(f"Window self-test failed ({result.returncode})")
        data = json.loads(report.read_bytes())
        print("native-report.json", json.dumps(data, sort_keys=True), flush=True)
        if (data["engine"] != "gpui-kit" or data["catalog"] < 130 or data["tabs"] < 12 or
                data.get("games") != ["gomoku", "corsair"] or
                len(data["exercises"]) < 9 or data["viewport"][0] < 500):
            raise RuntimeError("Native interaction check incomplete")
        if not args.binary_only:
            if not data["companion"] or not data["notices"]:
                raise RuntimeError("Missing native companion or license notices")
            check_editor(exe, work)


if __name__ == "__main__":
    main()
