"""Build the single-file script bundle and the Shadowrocket module.

Usage: python3 tools/build.py --repo OWNER/REPO [--branch main]
"""
import argparse
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VERSION = '1.0.0'
ASSET = 'Netflix.ZhEn.bundle.js'
MODULE = 'Netflix.ZhEn.srmodule'
SOURCES = ['vtt_core.js', 'indexed_core.js', 'config.js', 'google.js', 'pipeline.js', 'render.js']

SETUP = """
var DEVICE_CONFIG;
try{DEVICE_CONFIG=DSPublicConfig21.resolve(typeof $argument==='undefined'?'':$argument);}
catch(e){try{console.log('Netflix-ZhEn ARGUMENT_DEFAULTS');}catch(ignore){}DEVICE_CONFIG=DSConfig21.resolve({});}
"""


def bundle():
    intro = (f'// Netflix-ZhEn-Subtitles {VERSION}: English original + Simplified Chinese for Netflix on Apple TV.\n'
             '// Derived from Netflix-ZhAr-Subtitles (MIT, (c) 2026 Ameder0201). See LICENSE.\n(function(){\n')
    body = '\n'.join((ROOT / 'src' / name).read_text() for name in SOURCES)
    return intro + body + SETUP + (ROOT / 'src' / 'gateway.js').read_text() + '\n})();\n'


def module(repo, branch):
    runtime = f'https://raw.githubusercontent.com/{repo}/{branch}/dist/{ASSET}'
    return f"""#!name = Netflix 中英双语 · Apple TV
#!desc = 简体中文翻译＋英文原字幕（Google 翻译）。保持字幕分段原长，放不下时只显示中文，再放不下保留原字幕。使用时请停用 DualSubs: Netflix。
#!version = {VERSION}
#!homepage = https://github.com/{repo}
[Script]
Netflix.ZhEn = type=http-request, pattern=^https?:\\/\\/[^/]+\\.oca\\.nflxvideo\\.net\\/\\?o=\\d+&v=\\d+&e=\\d+&t=.+, requires-body=0, timeout=35, script-path={runtime}, argument=Provider=Google&SourceLanguage=AUTO&Position=zh-first&Layout=bilingual
[MITM]
hostname = %APPEND% *.oca.nflxvideo.net
tcp-connection = true
"""


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--repo', required=True)
    parser.add_argument('--branch', default='main')
    args = parser.parse_args()
    out = ROOT / 'dist' / ASSET
    out.write_text(bundle())
    check = subprocess.run(['node', '--check', str(out)], capture_output=True, text=True)
    if check.returncode:
        raise SystemExit('Syntax check failed:\n' + check.stderr)
    (ROOT / 'modules' / MODULE).write_text(module(args.repo, args.branch))
    print(f'Built {out.relative_to(ROOT)} ({out.stat().st_size} bytes) and modules/{MODULE} for {args.repo}@{args.branch}')


if __name__ == '__main__':
    main()
