"""Exercise the actual GPUI WebView and read back a native download in a clean profile."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

binary = Path(sys.argv[1]).resolve(strict=True)
with tempfile.TemporaryDirectory(prefix="workshop-smoke-", ignore_cleanup_errors=True) as temp:
    directory = Path(temp).resolve() / 'clean'
    environment = dict(os.environ, WORKSHOP_TEST_DIRECTORY=str(directory))
    result = None
    try:
        result = subprocess.run([binary, '--self-test'], env=environment, timeout=120, check=False)
    finally:
        if directory.exists():
            print('Exported files', [item.name for item in directory.iterdir() if item.is_file()], flush=True)
        for path in [directory/'startup-error.txt', directory/'native-report.json']:
            if path.is_file():
                print(path.name, path.read_text(encoding='utf-8'), flush=True)
    assert result.returncode == 0, result.returncode
    report = json.loads((directory/'native-report.json').read_text(encoding='utf-8'))
    assert report['ok'] and report['count'] == 76, report
    assert report['name'] == 'formatted.json', report
    sample = json.loads((directory/'formatted.json').read_text(encoding='utf-8'))
    assert sample == {'a':[True,None,'x'], 'b':1}, sample
    assert (directory/'工坊测试.txt').read_text(encoding='utf-8') == 'local output'
    preferences = json.loads((directory/'preferences.json').read_text(encoding='utf-8'))
    assert preferences['favorites'] == ['json-format']
    assert preferences['recent'][:2] == ['photocraft', 'json-format']
    print('PASS native window, WebView rendering, IPC, preferences, JSON processing, file export and PhotoCraft')
