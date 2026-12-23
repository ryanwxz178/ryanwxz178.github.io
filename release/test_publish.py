"""Offline checks for the release gate. All uploads and API reads use test doubles."""
import hashlib
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import publish as release


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        self.previous = Path.cwd()
        self.tmp = TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        os.chdir(self.tmp.name)
        self.addCleanup(os.chdir, self.previous)
        Path('Cargo.toml').write_text('[package]\nversion="1.0.0"\n')
        self.a = {'version': '1.0.0', 'source': 'a' * 40, 'run': 1234, 'transfer': 'b' * 40,
                  'sha256': {}}
        Path('dist').mkdir()
        Path('mac').mkdir()
        for suffix in release.SUFFIXES:
            name = 'LittleWorkshop-1.0.0-' + suffix
            data = ('installer-' + suffix).encode('ascii')
            self.a['sha256'][name] = hashlib.sha256(data).hexdigest()
            if suffix.endswith('.dmg'):
                Path('mac/disk.part-ab').write_bytes(data[6:])
                Path('mac/disk.part-aa').write_bytes(data[:6])
            else:
                (Path('dist') / name).write_bytes(data)
        self.build = dict(id=self.a['run'], actor={'login':'ryanwxz178'},
                          repository={'full_name':release.REPO}, head_repository={'full_name':release.REPO},
                          event='push', head_branch=release.BRANCH, path='.github/workflows/desktop.yml',
                          head_sha=self.a['source'],conclusion='success',status='completed')
        self.jobs = [dict(run_id=self.a['run'], head_sha=self.a['source'],
                          name='Build and test '+s,conclusion='success')
                     for s in ('windows-x64', 'linux-amd64', 'macos-arm64', 'macos-x64')]
        self.signatures = dict(name='Verify Windows release signatures', conclusion='success')
        self.signed = dict(name='Sign and install Windows setup', conclusion='success')
        self.jobs[0]['steps'] = [self.signed, self.signatures]
        self.tag = dict(object=dict(type='commit',sha=self.a['source']))
        self.api = self.enterContext(patch.object(release, 'api'))
        self.cli = self.enterContext(patch.object(release, 'gh'))
        self.enterContext(patch.dict(os.environ, GITHUB_OUTPUT='outputs'))

    def test_exact_run_and_tag(self):
        self.api.side_effect = [self.build,self.tag,dict(jobs=self.jobs)]
        release.validate(self.a)
        self.assertEqual(Path('outputs').read_text(), 'run=1234\ntransfer=' + self.a['transfer'] + '\n')
        for change in (dict(id=4321),dict(actor={'login':'someone-else'}),dict(head_branch='main'),dict(event='pull_request'),dict(conclusion='cancelled'),
                       dict(head_sha='c'*40),dict(path='.github/workflows/other.yml')):
            self.api.side_effect = [{**self.build, **change}, self.tag, dict(jobs=self.jobs)]
            with self.assertRaises(ValueError):
                release.validate(self.a)
        self.api.side_effect = [self.build,dict(object=dict(type='commit',sha='c'*40))]
        with self.assertRaises(ValueError):
            release.validate(self.a)
        self.api.side_effect = [self.build,self.tag,dict(jobs=self.jobs[1:])]
        with self.assertRaises(ValueError):
            release.validate(self.a)
        self.cli.assert_not_called()

    def test_wrong_source_and_duplicate_jobs(self):
        for bad in (dict(head_sha='c'*40), dict(run_id=4321), dict(conclusion='cancelled')):
            jobs = [dict(self.jobs[0],**bad), *self.jobs[1:]]
            self.api.side_effect = [self.build,self.tag,dict(jobs=jobs)]
            with self.assertRaises(ValueError):
                release.validate(self.a)
        self.api.side_effect = [self.build,self.tag,dict(jobs=[*self.jobs,self.jobs[0]])]
        with self.assertRaises(ValueError):
            release.validate(self.a)
        self.assertFalse(Path('outputs').exists())
        self.cli.assert_not_called()

    def test_signed_or_explicit_unsigned_windows_build_is_required(self):
        unsigned = [
            dict(name='Build and install unsigned Windows test setup', conclusion='success'),
            dict(name='Sign and install Windows setup', conclusion='skipped'),
            dict(name='Verify Windows release signatures', conclusion='skipped'),
        ]
        jobs = [dict(self.jobs[0], steps=unsigned), *self.jobs[1:]]
        self.api.side_effect = [self.build, self.tag, dict(jobs=jobs)]
        release.validate(self.a)
        for steps in ([], unsigned[:1], [unsigned[0], self.signatures],
                      [*unsigned, self.signatures], [unsigned[0], dict(unsigned[2], conclusion='failure')],
                      [self.signed, dict(self.signatures, conclusion='skipped')],
                      [self.signatures] * 2):
            jobs = [dict(self.jobs[0], steps=steps), *self.jobs[1:]]
            self.api.side_effect = [self.build, self.tag, dict(jobs=jobs)]
            with self.assertRaisesRegex(ValueError, 'Authenticode'):
                release.validate(self.a)
        self.cli.assert_not_called()

    def test_broken_segment(self):
        Path('mac/disk.part-ab').write_bytes(b'unexpected')
        with self.assertRaises(ValueError):
            release.assemble(self.a)
        self.assertFalse((release.DIST/release.CHECKS).exists())

    def test_extra_or_modified_upload_stops_before_draft(self):
        release.assemble(self.a)
        extra = Path('dist/other')
        extra.write_bytes(b'no')
        with self.assertRaises(ValueError):
            release.publish(self.a)
        extra.unlink()
        (release.DIST/release.CHECKS).write_bytes(b'changed')
        with self.assertRaises(ValueError):
            release.publish(self.a)
        self.cli.assert_not_called()

    def test_compare_every_uploaded_file_before_publication(self):
        release.assemble(self.a)
        files = [dict(state='uploaded',name=p.name,digest='sha256:'+release.file_hash(p))
                 for p in release.DIST.iterdir()]
        self.assertEqual(len(files), 5)
        for damaged in (True, False):
            self.cli.reset_mock()
            self.cli.side_effect=['',json.dumps(dict(databaseId=9,isDraft=True)),'']
            draft = dict(draft=True, tag_name='workshop-v1.0.0', assets=[f.copy() for f in files])
            if damaged:
                draft['assets'][1]['digest']='sha256:'+'0'*64
            self.api.side_effect=[draft,self.tag]
            if damaged:
                with self.assertRaises(ValueError):
                    release.publish(self.a)
                self.assertEqual(self.cli.call_count,2)
            else:
                release.publish(self.a)
                self.assertEqual(self.cli.call_args.args[:3], ('release','edit','workshop-v1.0.0'))
                self.assertIn('--draft=false', self.cli.call_args.args)


if __name__ == '__main__':
    unittest.main()
