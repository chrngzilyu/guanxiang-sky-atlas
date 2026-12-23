"""Assemble the portable build and source from an explicit allowlist, with an optional existing film."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from shutil import copyfile
from hashlib import sha256
import sys

root = Path(__file__).resolve().parents[1]
output = root / 'local-recordings' / '交付'
if '--t34' in sys.argv:
    output = output / 'T34'
elif '--t31' in sys.argv:
    output = output / 'T31'
elif '--t29' in sys.argv:
    output = output / 'T29'
elif '--t28' in sys.argv:
    output = output / 'T28'
elif '--t27' in sys.argv:
    output = output / 'T27'
elif '--wiki' in sys.argv:
    output = output / 'T24-Wiki'
elif '--daybook' in sys.argv:
    output = output / 'T24-T25'
output.mkdir(parents=True, exist_ok=True)

def package(name, entries):
    target = output / f'Guanxiang-{name}.zip'
    with ZipFile(target, 'w', compression=ZIP_DEFLATED, compresslevel=8) as z:
        for entry in entries:
            path = root / entry
            if not path.exists():
                raise FileNotFoundError(path)
            for file in sorted(path.rglob('*')) if path.is_dir() else [path]:
                if file.is_file() and '__pycache__' not in file.parts and file.suffix not in ('.pyc', '.log'):
                    z.write(file, file.relative_to(root).as_posix())
        if name == 'offline':
            z.write(root / 'docs' / 'OFFLINE.txt', '先读我.txt')
    with ZipFile(target) as z:
        assert not z.testzip()
        print(target.name, len(z.namelist()), target.stat().st_size)
    return target

offline = package('offline', ['启动观象.cmd', 'tools/serve.mjs', 'dist'])
if '--offline-only' in sys.argv:
    sys.exit()
source = package('source', ['.gitignore', 'AGENTS.md', 'README.md', 'index.html', '启动观象.cmd',
                            'package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts',
                            'dist', 'public', 'src', 'reference', 'planning', 'docs', 'tools'])
film = output / 'Guanxiang-demo.mp4'
files = [offline, source, output / 'CREDITS.txt']
if '--with-film' in sys.argv:
    copyfile(root / 'local-recordings' / film.name, film)
    files.append(film)
copyfile(root / 'public/CREDITS.txt', output / 'CREDITS.txt')
with (output / 'SHA256.txt').open('w', encoding='utf8') as f:
    for file in files:
        f.write(f'{sha256(file.read_bytes()).hexdigest()}  {file.name}\n')
