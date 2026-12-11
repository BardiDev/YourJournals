"""Build a portable Windows x64 zip using the current CPython installation and system C# compiler."""
import argparse
import os
from importlib.metadata import distributions
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def build(stage, archives_only=False):
    OUT = stage / 'Daybook'
    RUNTIME = OUT / 'runtime'
    (ROOT / 'dist').mkdir(exist_ok=True)
    if os.name != 'nt':
        raise SystemExit('Build on Windows with a full CPython installation.')
    compiler = Path(os.environ['WINDIR']) / 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    base = Path(sys.base_prefix)
    RUNTIME.mkdir(parents=True, exist_ok=True)
    subprocess.run([compiler, '/nologo', '/target:winexe', '/platform:x64', '/optimize+',
                    '/reference:System.Windows.Forms.dll', '/reference:System.Drawing.dll',
                    '/win32icon:'+str(ROOT/'web/assets/daybook.ico'),
                    '/reference:System.Web.Extensions.dll', '/out:'+str(OUT/'Daybook.exe'), ROOT/'windows/Launcher.cs'], check=True)
    for f in [base/'python.exe', base/'LICENSE.txt', *base.glob('*.dll')]:
        shutil.copy2(f, RUNTIME/f.name)
    shutil.copytree(base/'DLLs', RUNTIME/'DLLs', dirs_exist_ok=True,
                    ignore=shutil.ignore_patterns('*test*','*_tkinter*','tk86*','tcl86*'))
    excludes = shutil.ignore_patterns('site-packages','__pycache__','*.pyc','test','tests','idlelib','tkinter',
                                      'ensurepip','lib2to3','turtledemo','venv')
    shutil.copytree(base/'Lib', RUNTIME/'Lib', dirs_exist_ok=True, ignore=excludes)
    # Keep package metadata and licenses. No unrelated site-packages or private build inputs.
    deps = {'fido2','cryptography','cffi','pycparser','tzdata'}
    local = ROOT/'.builddeps/release'
    source = local if local.is_dir() else base/'Lib/site-packages'
    site = RUNTIME/'Lib/site-packages'
    copied = set()
    for package in distributions(path=[str(source)]):
        name = package.metadata['Name'].lower()
        if name not in deps: continue
        for rel in package.files or ():
            if '..' in rel.parts or rel.is_absolute() or '__pycache__' in rel.parts: continue
            src = source / rel
            if src.is_file():
                (site/rel).parent.mkdir(parents=True,exist_ok=True)
                shutil.copy2(src,site/rel)
        copied.add(name)
    if copied != deps:
        raise SystemExit('Install requirements-desktop.txt before building')
    # Copy only project source, web assets and public documentation.
    for folder in ('web','daybook','docs'):
        shutil.copytree(ROOT/folder, OUT/folder, dirs_exist_ok=True,ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
    for name in ('README.md','README_FA.md','Protect-DaybookData.ps1'):
        shutil.copy2(ROOT/name, OUT/name)
    archive = ROOT/'dist/Daybook-Windows-x64.zip'
    with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for folder in ('web','daybook','docs','runtime'):
            for f in sorted((OUT/folder).rglob('*')):
                if f.is_file() and '__pycache__' not in f.parts and f.suffix != '.pyc':
                    z.write(f,Path('Daybook')/f.relative_to(OUT))
        for name in ('Daybook.exe','README.md','README_FA.md','Protect-DaybookData.ps1'):
            z.write(OUT/name,'Daybook/'+name)
    if not archives_only:
        shutil.copytree(OUT, ROOT/'dist'/'Daybook', dirs_exist_ok=True)
        shutil.copy2(OUT/'Daybook.exe', ROOT/'Daybook.exe')
    print(archive, round(archive.stat().st_size/1048576,1), 'MiB')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archives-only', action='store_true', help='Build the release zip without updating the local launcher or runtime')
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix='daybook-build-') as tmp:
        build(Path(tmp), args.archives_only)

