"""Asks the text reader built into Windows what it reads in a list of images (an outside judge: it is not our code)."""
import json
import subprocess
import tempfile
from pathlib import Path

SCRIPT = Path(__file__).with_name('ocr.ps1')


def read(files, lang='en-US'):
    """files: paths, or (path, language) pairs. Returns the texts, in the same order."""
    pairs = [(str(Path(f[0]).resolve()), f[1]) if isinstance(f, tuple) else (str(Path(f).resolve()), lang) for f in files]
    if not pairs:
        return []
    with tempfile.TemporaryDirectory() as tmp:
        todo, out = Path(tmp, 'list.txt'), Path(tmp, 'out.json')
        todo.write_text('\n'.join('|'.join(p) for p in pairs), encoding='utf-8')
        subprocess.run(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', str(SCRIPT), '-List', str(todo), '-Out', str(out)],
                       check=True, capture_output=True, text=True)
        return [r['text'] or '' for r in json.loads(out.read_text(encoding='utf-8'))]
