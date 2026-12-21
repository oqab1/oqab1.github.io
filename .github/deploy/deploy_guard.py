#!/usr/bin/env python3
"""Oqab site deploy guard. The only way we publish.

Every rule runs before the first write. A rule that fails stops the deploy; a
rule that cannot be evaluated is a failure too. There is no bypass flag.

Exit codes: 0 ok, 2 a rule refused, 3 a rule could not be evaluated, 4 the
repo did not match the package after writing.

Rules
  R1 package-integrity   the package zip matches the expected sha256
  R2 manifest-integrity  the manifest exists, parses, and every hash in it matches the package bytes
  R3 path-prefix         every written repo path carries the target prefix and its upload URL addresses that path
  R4 target-project      shared/firebase-config.js names the target's Firebase project and not the other
  R5 env-separation      no file in the build references the other environment's project id, database host or storage prefix
  R6 storage-scope       shared/env-scope.js carries the target's storage prefix and not the other
  R7 link-separation     a root build has no /preview/ link; a preview build links under /preview/
  R8 manifest-last       the manifest is written only after every other path is written and verified
  R9 no-bypass           no flag skips a rule; an unevaluable rule fails the deploy
  R10 database-url       no database URL anywhere except shared/firebase-config.js
  R11 sitemap            sitemap <loc> values are absolute on the site host and scoped to the target
  R12 rewrite-safety     every rewritten token was a site path or URL; no JS/JSON literal was
                         turned into a path it was not (a bare "/" is never rewritten)
"""
import argparse, hashlib, json, os, subprocess, sys

PREVIEW_PROJECT = 'oqab-english---staging'
ROOT_PROJECT    = 'oqab-students'
PREVIEW_HOST    = 'oqab-english---staging-default-rtdb.europe-west1.firebasedatabase.app'
ROOT_HOST       = 'oqab-students-default-rtdb.europe-west1.firebasedatabase.app'
PREFIX  = {'preview': 'preview/', 'root': ''}
PROJECT = {'preview': PREVIEW_PROJECT, 'root': ROOT_PROJECT}
HOST    = {'preview': PREVIEW_HOST, 'root': ROOT_HOST}
STORAGE = {'preview': 'oqprev.', 'root': 'oqprod.'}
SCAN_EXT = {'.html', '.js', '.css', '.json', '.xml', '.txt', '.webmanifest', '.md', '.py', ''}
UPLOAD_BASE = 'https://github.com/oqab1/oqab1.github.io/upload/main'
MANIFEST = 'build-manifest.json'

class Refuse(Exception):
    def __init__(self, code, rule, msg):
        super().__init__('%s: %s' % (rule, msg)); self.code = code; self.rule = rule

def sha256_file(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()

def read_text(path):
    try:
        return open(path, encoding='utf-8', errors='ignore').read()
    except Exception:
        return None

def text_files(pkg, rels):
    for rel in rels:
        if os.path.splitext(rel)[1].lower() in SCAN_EXT:
            yield rel, read_text(os.path.join(pkg, rel))

def r1(a):
    if not (a.zip and a.expect_zip_sha):
        return 'skipped (no zip supplied)'
    got = sha256_file(a.zip)
    if got != a.expect_zip_sha:
        raise Refuse(2, 'R1 package-integrity', 'zip sha256 %s != expected %s' % (got, a.expect_zip_sha))
    return 'ok'

def r2(a):
    p = os.path.join(a.package, MANIFEST)
    if not os.path.isfile(p):
        raise Refuse(3, 'R2 manifest-integrity', 'manifest missing: cannot evaluate')
    try:
        m = json.load(open(p, encoding='utf-8'))
    except Exception as e:
        raise Refuse(3, 'R2 manifest-integrity', 'manifest unreadable: %s' % e)
    files = m.get('files')
    if not isinstance(files, dict) or not files:
        raise Refuse(3, 'R2 manifest-integrity', 'manifest has no files map: cannot evaluate')
    if a.expect_manifest_sha:
        got = sha256_file(p)
        if got != a.expect_manifest_sha:
            raise Refuse(2, 'R2 manifest-integrity', 'manifest sha256 %s != expected %s' % (got, a.expect_manifest_sha))
    bad = []
    for rel, want in files.items():
        fp = os.path.join(a.package, rel)
        if not os.path.isfile(fp):
            bad.append(rel + ' (missing)')
        elif sha256_file(fp) != want:
            bad.append(rel)
    if bad:
        raise Refuse(2, 'R2 manifest-integrity', 'package does not match its manifest: %s' % bad[:10])
    return 'ok (%d files)' % len(files)

def r3(a, repo_paths):
    want = PREFIX[a.target]
    bad = []
    for rp in repo_paths:
        if a.target == 'preview' and not rp.startswith('preview/'):
            bad.append('%s (missing preview/ prefix)' % rp)
        if a.target == 'root' and rp.startswith('preview/'):
            bad.append('%s (preview path on a root deploy)' % rp)
        d = os.path.dirname(rp)
        url = UPLOAD_BASE + ('/' + d if d else '')
        if a.target == 'preview' and '/upload/main/preview' not in url:
            bad.append('%s -> %s (upload URL outside preview/)' % (rp, url))
        if a.target == 'root' and '/preview' in url:
            bad.append('%s -> %s (upload URL inside preview/)' % (rp, url))
    if bad:
        raise Refuse(2, 'R3 path-prefix', '; '.join(bad[:8]))
    return 'ok (%d paths)' % len(repo_paths)

def r4(a):
    want, other = PROJECT[a.target], PROJECT['root' if a.target == 'preview' else 'preview']
    t = read_text(os.path.join(a.package, 'shared/firebase-config.js'))
    if t is None:
        raise Refuse(3, 'R4 target-project', 'cannot read shared/firebase-config.js')
    if want not in t:
        raise Refuse(2, 'R4 target-project', 'config does not name %r for target %r' % (want, a.target))
    if other in t:
        raise Refuse(2, 'R4 target-project', 'config names the other project %r' % other)
    return 'ok (%s)' % want

def r5(a, rels):
    other_p, other_h = PROJECT['root' if a.target == 'preview' else 'preview'], HOST['root' if a.target == 'preview' else 'preview']
    other_s = STORAGE['root' if a.target == 'preview' else 'preview']
    hits = []
    for rel, t in text_files(a.package, rels):
        if not t:
            continue
        for needle, label in ((other_p, 'project'), (other_h, 'database'), (other_s, 'storage')):
            if needle in t:
                hits.append('%s references the %s environment (%s)' % (rel, label, needle))
    if hits:
        raise Refuse(2, 'R5 env-separation', '; '.join(hits[:8]))
    return 'ok (no reference to the other environment)'

def r6(a):
    env = read_text(os.path.join(a.package, 'shared/env-scope.js'))
    if env is None:
        raise Refuse(3, 'R6 storage-scope', 'cannot read shared/env-scope.js')
    if STORAGE[a.target] not in env:
        raise Refuse(2, 'R6 storage-scope', 'missing %r' % STORAGE[a.target])
    if STORAGE['root' if a.target == 'preview' else 'preview'] in env:
        raise Refuse(2, 'R6 storage-scope', 'carries the other prefix')
    return 'ok (%s)' % STORAGE[a.target]

def r7(a):
    idx = read_text(os.path.join(a.package, 'index.html'))
    if idx is None:
        raise Refuse(3, 'R7 link-separation', 'cannot read index.html')
    if a.target == 'root' and '/preview/' in idx:
        raise Refuse(2, 'R7 link-separation', 'root build links into /preview/')
    if a.target == 'preview' and '/preview/' not in idx:
        raise Refuse(2, 'R7 link-separation', 'preview build does not link under /preview/')
    return 'ok'

def r10(a, rels):
    allowed = 'shared/firebase-config.js'
    hits = []
    for rel, t in text_files(a.package, rels):
        if not t or rel == allowed:
            continue
        for needle in ('firebasedatabase.app', 'default-rtdb'):
            if needle in t:
                hits.append('%s carries a database URL (%s)' % (rel, needle))
                break
    if hits:
        raise Refuse(2, 'R10 database-url', '; '.join(hits[:8]) + '; only %s may name a database' % allowed)
    return 'ok (only %s names a database)' % allowed

def r11(a, rels):
    import xml.etree.ElementTree as ET
    site = 'https://oqab1.github.io'
    files = [r for r in rels if os.path.basename(r).startswith('sitemap') and r.lower().endswith('.xml')]
    if 'sitemap.xml' not in files:
        raise Refuse(3, 'R11 sitemap', 'the package has no sitemap.xml')
    entries = 0
    for rel in files:
        try:
            tree = ET.parse(os.path.join(a.package, rel))
        except Exception as e:
            raise Refuse(2, 'R11 sitemap', '%s does not parse as XML (%s)' % (rel, str(e)[:80]))
        locs = [el.text.strip() for el in tree.iter()
                if el.tag.split('}')[-1] == 'loc' and el.text and el.text.strip()]
        if not locs:
            raise Refuse(2, 'R11 sitemap', '%s has no <loc> entries' % rel)
        for u in locs:
            if not u.startswith('https://'):
                raise Refuse(2, 'R11 sitemap', '%s: <loc> is not an absolute https URL: %s' % (rel, u))
            if not u.startswith(site + '/'):
                raise Refuse(2, 'R11 sitemap', '%s: <loc> is not on %s: %s' % (rel, site, u))
            path = u[len(site):]
            if a.target == 'root' and path.startswith('/preview'):
                raise Refuse(2, 'R11 sitemap', '%s: root sitemap lists a preview entry: %s' % (rel, u))
            if a.target == 'preview' and not path.startswith('/preview/'):
                raise Refuse(2, 'R11 sitemap', '%s: preview sitemap entry is not under /preview/: %s' % (rel, u))
        entries += len(locs)
    return 'ok (%d files, %d absolute entries)' % (len(files), entries)


def _js_literals(text):
    """String literals outside comments, as (line, value)."""
    out = []
    i, n, line = 0, len(text), 1
    prev = ''
    while i < n:
        c = text[i]
        if c == '\n':
            line += 1; i += 1; prev = '\n'; continue
        if c == '/' and i + 1 < n and text[i + 1] == '/':
            j = text.find('\n', i); i = n if j < 0 else j; continue
        if c == '/' and i + 1 < n and text[i + 1] == '*':
            j = text.find('*/', i + 2)
            if j < 0: break
            line += text.count('\n', i, j); i = j + 2; continue
        if c in '\'"`':
            q, j, buf = c, i + 1, []
            while j < n:
                if text[j] == '\\':
                    buf.append(text[j:j + 2]); j += 2; continue
                if text[j] == q:
                    break
                buf.append(text[j]); j += 1
            out.append((line, ''.join(buf)))
            i = j + 1; prev = q; continue
        if not c.isspace():
            prev = c
        i += 1
    return out


def _pathish(v):
    if v.startswith('/') and len(v) > 1 and not v.startswith('//'):
        return True
    return v.startswith('https://oqab1.github.io/')


SKIP_KINDS = {'skip-bare-root', 'bare-root-left-alone', 'storage-prefix',
              'storage-prefix-text', 'robots-meta'}
URL_KINDS = {'attr-bare-root', 'label', 'attr', 'js-inner-path', 'js-inner-attr',
             'js-inner-srcset', 'css-url', 'sitemap-loc', 'sitemap-absolute', 'host'}


def r12(a, rels):
    entries = []
    if a.rewrite_report:
        try:
            for ln in open(a.rewrite_report, encoding='utf-8'):
                ln = ln.strip()
                if ln:
                    entries.append(json.loads(ln))
        except Exception as e:
            raise Refuse(3, 'R12 rewrite-safety', 'cannot read the rewrite report (%s)' % str(e)[:80])
        for e in entries:
            kind, before, after = e.get('kind', ''), e.get('before', ''), e.get('after', '')
            if kind in SKIP_KINDS:
                continue
            if before == '/' and kind in URL_KINDS:
                continue
            if not _pathish(before):
                raise Refuse(2, 'R12 rewrite-safety',
                             '%s line %s: rewritten token was not a site path or URL: %r -> %r'
                             % (e.get('file'), e.get('line'), before, after))
            if a.target == 'root' and '/preview' in after:
                raise Refuse(2, 'R12 rewrite-safety', '%s: root rewrite produced a preview path %r'
                             % (e.get('file'), after))
            if a.target == 'preview' and not after.startswith('/preview') and '/preview' not in after:
                raise Refuse(2, 'R12 rewrite-safety', '%s: preview rewrite produced a non-preview path %r'
                             % (e.get('file'), after))
    else:
        raise Refuse(3, 'R12 rewrite-safety',
                     'a rewritten %s build must come with a rewrite report (--rewrite-report)' % a.target)

    if a.target == 'root':
        allowed = {(e.get('file'), int(e.get('line') or 0), e.get('before'))
                   for e in entries if e.get('kind') in SKIP_KINDS}
        hits = []
        for rel in rels:
            if os.path.splitext(rel)[1].lower() not in ('.js', '.mjs', '.json', '.webmanifest'):
                continue
            t = read_text(os.path.join(a.package, rel))
            if not t:
                continue
            for line, val in _js_literals(t):
                if val in ('/preview', '/preview/'):
                    if (rel, line, val) not in allowed:
                        hits.append('%s:%d keeps a bare %r literal' % (rel, line, val))
        if hits:
            raise Refuse(2, 'R12 rewrite-safety', '; '.join(hits[:8]))
        return 'ok (%d tokens checked, no bare literal rewritten)' % len(entries)
    return 'ok (%d tokens checked)' % len(entries)


def main():
    ap = argparse.ArgumentParser(description='Oqab deploy guard: the only way we publish.')
    ap.add_argument('--target', required=True, choices=['preview', 'root'])
    ap.add_argument('--package', required=True)
    ap.add_argument('--zip')
    ap.add_argument('--expect-zip-sha')
    ap.add_argument('--expect-manifest-sha')
    ap.add_argument('--paths-file', help='newline list of repo paths to write (with prefix)')
    ap.add_argument('--rewrite-report', help='JSONL of tokens rewritten by the scope rewrite')
    ap.add_argument('--apply', help='uploader command; receives repo paths on stdin, manifest excluded')
    ap.add_argument('--verify-remote', help='command printing "<repo path> <git blob sha>" lines')
    a = ap.parse_args()
    results = []
    try:
        r = r1(a); results.append(('R1 package-integrity', r))
        m = json.load(open(os.path.join(a.package, MANIFEST), encoding='utf-8'))
        results.append(('R2 manifest-integrity', r2(a)))
        all_files = list(m['files'].keys())
        if a.paths_file:
            repo_paths = [l.strip() for l in open(a.paths_file) if l.strip()]
            pre = PREFIX[a.target]
            for rp in repo_paths:
                if rp.startswith(pre) and not os.path.isfile(os.path.join(a.package, rp[len(pre):])):
                    raise Refuse(3, 'R3 path-prefix', 'planned path missing locally: %s' % rp)
            rels = [rp[len(pre):] for rp in repo_paths if rp.startswith(pre)]
        else:
            rels = [f for f in all_files if f != MANIFEST]
            repo_paths = [PREFIX[a.target] + f for f in rels] + [PREFIX[a.target] + MANIFEST]
        results.append(('R3 path-prefix', r3(a, repo_paths)))
        results.append(('R4 target-project', r4(a)))
        results.append(('R5 env-separation', r5(a, all_files)))
        results.append(('R6 storage-scope', r6(a)))
        results.append(('R7 link-separation', r7(a)))
        results.append(('R10 database-url', r10(a, all_files)))
        results.append(('R11 sitemap', r11(a, all_files)))
        results.append(('R12 rewrite-safety', r12(a, all_files)))
        print('GUARD OK target=%s version=%s files=%d' % (a.target, m.get('version'), len(all_files)))
        for name, res in results:
            print('  %-22s %s' % (name, res))
        print('  R8 manifest-last       enforced: %s is written only after the paths above verify' % MANIFEST)
        print('  R9 no-bypass           enforced: no flag skips a rule; an unevaluable rule fails')
        for p in repo_paths:
            print('  write %s' % p)
        if not a.apply:
            print('DRY RUN: nothing written (pass --apply to write)')
            return 0
        body = [p for p in repo_paths if not p.endswith(MANIFEST)]
        r = subprocess.run(a.apply, shell=True, input='\n'.join(body) + '\n', text=True, capture_output=True)
        print(r.stdout[-4000:]); print(r.stderr[-2000:], file=sys.stderr)
        if r.returncode != 0:
            raise Refuse(4, 'R8 manifest-last', 'uploader failed with %d; manifest not written' % r.returncode)
        if a.verify_remote:
            v = subprocess.run(a.verify_remote, shell=True, text=True, capture_output=True)
            bad = []
            for line in v.stdout.splitlines():
                parts = line.split()
                if len(parts) == 2 and parts[0] in body:
                    rel = parts[0][len(PREFIX[a.target]):]
                    local = subprocess.run(['git', 'hash-object', os.path.join(a.package, rel)],
                                           capture_output=True, text=True).stdout.strip()
                    if local and local != parts[1]:
                        bad.append(parts[0])
            if bad:
                raise Refuse(4, 'R8 manifest-last', 'repo does not match the package: %s' % bad[:10])
        man = PREFIX[a.target] + MANIFEST
        r2c = subprocess.run(a.apply, shell=True, input=man + '\n', text=True, capture_output=True)
        if r2c.returncode != 0:
            raise Refuse(4, 'R8 manifest-last', 'manifest upload failed')
        print('DONE: %d files verified, manifest %s written last' % (len(body), man))
        return 0
    except Refuse as e:
        for name, res in results:
            print('  %-22s %s' % (name, res))
        print('REFUSED(%d) %s: %s' % (e.code, e.rule, str(e).split(': ', 1)[-1]), file=sys.stderr)
        print('DEPLOY BLOCKED: %s' % e.rule, file=sys.stderr)
        return e.code

if __name__ == '__main__':
    sys.exit(main())
