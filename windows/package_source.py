"""Build a GitHub-ready source archive from the public files in this checkout."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
TOP_LEVEL = (
    '.gitignore', 'README.md', 'README_FA.md', 'VERSION.txt',
    'requirements-desktop.txt', 'Protect-DaybookData.ps1', 'run.bat', 'run.sh', 'server.py',
    'data/.gitkeep',
)
SOURCE_FOLDERS = {
    '.github/workflows': {'.yml', '.yaml'},
    'daybook': {'.py'},
    'docs': {'.md', '.png', '.webp'},
    'tests': {'.py', '.mjs', '.cjs'},
    'web': {'.html', '.css', '.js', '.svg', '.png', '.webp', '.ico', '.woff', '.woff2', '.txt'},
    'windows': {'.py', '.cs'},
}


def sources():
    yield from (ROOT / name for name in TOP_LEVEL)
    for folder, extensions in SOURCE_FOLDERS.items():
        for path in sorted((ROOT / folder).rglob('*')):
            relative = path.relative_to(ROOT / folder)
            if any(part.startswith('.') or part in ('__pycache__', 'shots') for part in relative.parts):
                continue
            if path.is_file() and not path.is_symlink() and path.suffix in extensions:
                yield path


def main():
    target = ROOT / 'dist' / 'Daybook-GitHub-source.zip'
    target.parent.mkdir(exist_ok=True)
    with ZipFile(target, 'w', ZIP_DEFLATED, compresslevel=6) as archive:
        for path in sources():
            archive.write(path, 'Daybook/' + path.relative_to(ROOT).as_posix())
    print(target)


if __name__ == '__main__':
    main()
