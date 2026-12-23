"""Prepare an isolated Cargo path override for the locked Wayland EGL fix."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile
import tomllib

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'out'
CRATE = 'wgpu-hal-31.0.1'


def main():
    os.chdir(ROOT)
    packages = tomllib.loads(Path('Cargo.lock').read_text())['package']
    package, = [p for p in packages if p['name'] == 'wgpu-hal']
    if f"wgpu-hal-{package['version']}" != CRATE:
        raise ValueError('Recheck Wayland EGL support before updating wgpu-hal')
    home = Path(os.environ.get('CARGO_HOME', Path.home() / '.cargo'))
    archives = (home / 'registry/cache').glob(f'*/{CRATE}.crate')
    archive = next((p for p in archives if hashlib.sha256(p.read_bytes()).hexdigest() == package['checksum']), None)
    if not archive:
        raise ValueError('Run cargo fetch --locked --target x86_64-unknown-linux-gnu first')
    # Never edit Cargo's shared registry or relax lockfile verification.
    dest = OUT / 'renderer' / CRATE
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=OUT) as tmp:
        with tarfile.open(archive) as source:
            source.extractall(tmp, filter='data')
        tree = Path(tmp) / CRATE
        subprocess.run(['patch', '-p1', '-F0', '-i', ROOT / 'packaging/wayland-egl.patch'],
                       cwd=tree, check=True)
        if dest.exists():
            shutil.rmtree(dest)
        tree.rename(dest)
    config = OUT / 'linux-renderer.toml'
    config.write_text(f'paths = [{json.dumps(str(dest))}]\n')
    print(f'Linux renderer prepared from {CRATE} ({package["checksum"]})')


if __name__ == '__main__':
    main()
