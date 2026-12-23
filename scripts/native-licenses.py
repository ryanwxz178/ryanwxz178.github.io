"""Generate local license notices from the locked Rust graph for this platform."""
from __future__ import annotations

from collections import defaultdict
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def output(*args):
    return subprocess.check_output(args, cwd=ROOT, encoding='utf-8')


def notices(package):
    root = Path(package['manifest_path']).parent
    files = {path for path in root.iterdir() if re.match(
        r'^(?:licen[sc]es?|copying|copyright|notice|unlicense)(?:[-_.]|$)', path.name, re.I)}
    if package.get('license_file'):
        files.add(root / package['license_file'])
    for path in sorted(files):
        if path.is_dir():
            files_in_dir = sorted(path.iterdir())
        else:
            files_in_dir = [path]
        for file in files_in_dir:
            if not (file.is_file() and file.resolve().is_relative_to(root.resolve())):
                continue
            body = file.read_bytes()
            if b'\0' in body or len(body) > 512 * 1024:
                continue
            yield body.decode('utf-8', errors='replace').replace('\r\n', '\n').strip()


def main():
    host = next(line[6:] for line in output('rustc', '-vV').splitlines() if line.startswith('host: '))
    # The universal app contains both slices. In particular, x86 CPU dispatch
    # includes components absent from a graph filtered for Apple silicon.
    platforms = ['aarch64-apple-darwin', 'x86_64-apple-darwin'] if host.endswith('-apple-darwin') else [host]
    filters = [arg for target in platforms for arg in ('--filter-platform', target)]
    graph = json.loads(output('cargo', 'metadata', '--format-version=1', '--locked', *filters))
    used = {node['id'] for node in graph['resolve']['nodes']}
    packages = [p for p in graph['packages'] if p['source'] and p['id'] in used]
    blocked = {'gpui-webview', 'wry', 'tauri', 'webkit2gtk', 'webview2-com', 'cef'}
    if {p['name'] for p in packages} & blocked:
        raise RuntimeError('Embedded browser detected in the native dependency graph')
    listing = ['Little Workshop · Rust components', ', '.join(platforms), '']
    listing.extend((ROOT / 'assets' / 'face' / f).read_text(encoding='utf-8') for f in ('NOTICE', 'LICENSE'))
    texts = defaultdict(set)
    for p in sorted(packages, key=lambda pkg: (pkg['name'], pkg['version'])):
        title = f"{p['name']} {p['version']}"
        listing.append(f"{title}   {p['license'] or 'See notices below'}")
        if p['authors']:
            listing.append('   ' + ', '.join(p['authors']))
        listing.append(f"   https://crates.io/crates/{p['name']}/{p['version']}")
        for text in notices(p):
            if text:
                texts[text].add(title)
    for text, names in texts.items():
        listing.extend(['', '----------------------------------', ', '.join(sorted(names)), '', text])
    result = '\n'.join(listing) + '\n'
    if not all(prefix in result for prefix in ('gpui-kit ', 'gpui-component ', 'lopdf ', 'openh264 ', 'Apache License')):
        raise RuntimeError('Incomplete native license collection')
    directory = ROOT / 'out'
    directory.mkdir(exist_ok=True)
    (directory / 'native-licenses.txt').write_bytes(result.encode('utf-8'))
    print(f'Collected {len(packages)} Rust components and {len(texts)} distinct notices.')


if __name__ == '__main__':
    main()
