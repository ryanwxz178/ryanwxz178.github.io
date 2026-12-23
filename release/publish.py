"""Release only approved installer bytes from a successful build. Never run them here."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tomllib

REPO = 'ryanwxz178/ryanwxz178.github.io'
BRANCH = 'codex/workshop-desktop'
SUFFIXES = ('windows-x64-setup.exe', 'linux-amd64.deb', 'linux-x86_64.rpm', 'macos-universal.dmg')
DIST = Path('dist')
CHECKS = 'SHA256SUMS.txt'


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def hashes(approved):
    version = approved['version']
    require(re.fullmatch(r'\d+\.\d+\.\d+', version), 'Invalid version')
    with open('Cargo.toml', 'rb') as source:
        require(version == tomllib.load(source)['package']['version'], 'Version mismatch')
    for ref in ('source', 'transfer'):
        require(re.fullmatch(r'[0-9a-f]{40}', approved[ref]), 'Invalid revision')
    require(type(approved['run']) is int and approved['run'] > 0, 'Invalid run')
    expected = {f'LittleWorkshop-{version}-{tail}' for tail in SUFFIXES}
    require(expected == set(approved['sha256']), 'Unexpected installer set')
    require(all(re.fullmatch('[0-9a-f]{64}', digest) for digest in approved['sha256'].values()),
            'Invalid SHA256')
    return approved['sha256']


def gh(*args):
    return subprocess.check_output(['gh', *args], text=True)


def api(endpoint):
    return json.loads(gh('api', f'repos/{REPO}/{endpoint}'))


def validate(approved):
    hashes(approved)
    build = api(f'actions/runs/{approved["run"]}')
    require(build['id'] == approved['run'] and build['actor']['login'] == REPO.split('/')[0]
            and build['repository']['full_name'] == REPO and build['head_repository']['full_name'] == REPO
            and build['event'] == 'push' and build['head_branch'] == BRANCH
            and build['path'] == '.github/workflows/desktop.yml' and build['head_sha'] == approved['source']
            and build['conclusion'] == 'success' and build['status'] == 'completed', 'Build mismatch')
    tag = api(f'git/ref/tags/workshop-v{approved["version"]}')['object']
    require(tag['type'] == 'commit' and tag['sha'] == approved['source'], 'Tag mismatch')
    jobs = api(f'actions/runs/{approved["run"]}/jobs?per_page=100')['jobs']
    require(len(jobs) == 4 and all(j['run_id'] == approved['run'] and j['head_sha'] == approved['source']
                                   for j in jobs), 'Job source mismatch')
    require({j['name'] for j in jobs if j['conclusion'] == 'success'} ==
            {f'Build and test {system}' for system in ('windows-x64', 'macos-arm64', 'macos-x64', 'linux-amd64')},
            'The four platforms have not passed')
    windows = next(j for j in jobs if j['name'] == 'Build and test windows-x64')
    steps = windows.get('steps', [])
    conclusion = lambda name: [step.get('conclusion') for step in steps if step.get('name') == name]
    signatures = conclusion('Verify Windows release signatures')
    signed = conclusion('Sign and install Windows setup') == ['success']
    if signed:
        require(signatures == ['success'], 'Missing or failed Windows Authenticode verification')
    else:
        # Signing configuration is optional. An explicitly unsigned build must
        # have built the unsigned installer and skipped both signing steps.
        require(conclusion('Build and install unsigned Windows test setup') == ['success']
                and conclusion('Sign and install Windows setup') == ['skipped']
                and signatures == ['skipped'],
                'Missing or failed Windows Authenticode verification')
    with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='ascii') as output:
        for key in ('run', 'transfer'):
            print(f'{key}={approved[key]}', file=output)


def file_hash(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def verify(approved, include_checks):
    expected = hashes(approved).copy()
    manifest = ''.join(f'{expected[name]}  {name}\n' for name in sorted(expected)).encode('ascii')
    if include_checks:
        expected[CHECKS] = hashlib.sha256(manifest).hexdigest()
    files = list(DIST.iterdir())
    require({f.name for f in files} == set(expected), 'Output directory mismatch')
    for f in files:
        require(f.is_file() and not f.is_symlink() and file_hash(f) == expected[f.name], f'Invalid {f}')
        print(expected[f.name], f.name)
    if not include_checks:
        (DIST / CHECKS).write_bytes(manifest)
    return expected


def assemble(approved):
    dmg = next(DIST / key for key in hashes(approved) if key.endswith('.dmg'))
    pieces = sorted(Path('mac').glob('disk.part-??'))
    require(len(pieces) > 0, 'No disk image')
    with dmg.open('xb') as out:
        for path in pieces:
            require(path.is_file() and not path.is_symlink(), 'Invalid DMG segment')
            with path.open('rb') as part:
                shutil.copyfileobj(part, out)
    verify(approved, False)


def publish(approved):
    expected = verify(approved, True)
    version = approved['version']
    tag = 'workshop-v' + version
    # A failed upload must stay private. Never edit or replace an existing release.
    gh('release', 'create', tag, '--repo', REPO, '--draft', '--verify-tag', '--target', approved['source'],
       '--title', f'小件工坊 · Little Workshop {version}', '--notes-file', 'release/notes.md',
       *[str(DIST / name) for name in sorted(expected)])
    release = json.loads(gh('release', 'view', tag, '--repo', REPO, '--json', 'databaseId,isDraft'))
    require(release['isDraft'], 'Expected a draft')
    draft = api(f'releases/{release["databaseId"]}')
    require(draft['draft'] and draft['tag_name'] == tag and api(f'git/ref/tags/{tag}')['object']['sha'] == approved['source'],
            'Unexpected release target')
    require({item['name']: item.get('digest') for item in draft['assets'] if item['state'] == 'uploaded'}
            == {k: 'sha256:' + v for k, v in expected.items()} and len(draft['assets']) == len(expected),
            'Uploaded file digests differ')
    print(gh('release', 'edit', tag, '--repo', REPO, '--draft=false', '--latest'))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    tasks = (validate, assemble, publish)
    parser.add_argument('step', choices=[task.__name__ for task in tasks])
    task = parser.parse_args().step
    next(f for f in tasks if f.__name__ == task)(json.loads(Path('release/approved.json').read_bytes()))
