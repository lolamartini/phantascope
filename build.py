#!/usr/bin/env python3
"""Inline the stylesheet, typefaces, and scripts into one portable file: dist/Phantascope.html"""
import base64, datetime, gzip, json, pathlib, re
root = pathlib.Path(__file__).parent
html = (root / 'index.html').read_text()
# the recordings used by the examples travel inside the page too, because a page opened from a file may not fetch them
clips = {f.stem: base64.b64encode(f.read_bytes()).decode() for f in sorted((root / 'examples' / 'audio').glob('*.mp3'))}
(root / 'examples' / 'audio.js').write_text('// Made by build.py from examples/audio. Do not edit.\nconst PHANTASCOPE_AUDIO = ' + json.dumps(clips, indent=0) + ';\n')
notes = {f.stem: base64.b64encode(f.read_bytes()).decode() for f in sorted((root / 'instruments').glob('*.mp3'))}
notes['map'] = json.loads((root / 'instruments' / 'map.json').read_text())
(root / 'instruments' / 'audio.js').write_text('// Made by build.py from the recordings in this folder. Do not edit.\nconst PHANTASCOPE_INSTRUMENTS = ' + json.dumps(notes, separators=(',', ':')) + ';\n')
(root / 'vendor' / 'lame.js').write_text('// Made by build.py from vendor/lame, the LAME MP3 encoder (LGPL 3, https://lame.sourceforge.io). Do not edit.\nconst PHANTASCOPE_LAME = ' + json.dumps((root / 'vendor' / 'lame' / 'lamejs.iife.js').read_text()).replace('</', '<\\/') + ';\n')
# the open source tools are kept as plain text, so that they cost nothing until one is used
tools, V = (root / 'tools.js').read_text(), root / 'vendor' / 'tools'
b64 = lambda f: base64.b64encode((V / f).read_bytes()).decode()
rnn = (V / 'rnnoise' / 'rnnoise-sync.js').read_text().replace('import.meta.url', 'undefined').replace('export default createRNNWasmModuleSync;', '')
sig = (V / 'signalsmith-stretch' / 'SignalsmithStretch.js').read_text().replace('SignalsmithStretch = ((Module, audioNodeKey) => {', 'var STRETCH_RAW = SignalsmithStretch;\nSignalsmithStretch = ((Module, audioNodeKey) => {')
code = {
    'voice': (rnn, {}), 'stretch': (sig, {}), 'flac': (f"self.FLAC_SCRIPT_LOCATION = {{'libflac.min.wasm.wasm': 'data:application/wasm;base64,{b64('libflac/libflac.min.wasm.wasm')}'}};\n" + (V / 'libflac' / 'libflac.min.wasm.js').read_text(), {}),
    'font': ('self.window = self;\n' + (V / 'soundfont2' / 'SoundFont2.js').read_text(), {}),
    'notes': ((V / 'basic-pitch' / 'basic-pitch.bundle.js').read_text(), {'wasm': b64('basic-pitch/tfjs-backend-wasm-simd.wasm'), 'model': (V / 'basic-pitch' / 'model.json').read_text(), 'weights': b64('basic-pitch/group1-shard1of1.bin')}),
}
packs = {k: base64.b64encode(gzip.compress((lib + '\n;' + tools + f'\nPHANTASCOPE_TOOL({json.dumps(k)}, {json.dumps(data)});').encode(), 9, mtime=0)).decode() for k, (lib, data) in code.items()}
(root / 'vendor' / 'tools.js').write_text('// Made by build.py from the code in vendor/tools. Do not edit.\nconst PHANTASCOPE_TOOLS = ' + json.dumps(packs, separators=(',', ':')) + ';\n')
css = re.sub(r"url\((fonts/[\w.-]+)\)", lambda m: 'url(data:font/woff2;base64,' + base64.b64encode((root / m[1]).read_bytes()).decode() + ')', (root / 'style.css').read_text())
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + css + '</style>')
html = html.replace('<link rel="stylesheet" href="lights/style.css">', '<style>\n' + (root / 'lights' / 'style.css').read_text() + '</style>')
for name in ('dsp.js', 'mix.js', 'midi.js', 'suite.js', 'lights/sound.js', 'lights/patterns.js', 'lights/engine.js', 'lights/themes.js', 'lights/room.js', 'vendor/tools.js', 'vendor/lame.js', 'instruments/audio.js', 'examples/audio.js', 'examples.js', 'app.js'):
    html = html.replace(f'<script src="{name}"></script>', '<script>\n' + (root / name).read_text() + '</script>')
# the licenses of the code inside the page travel with it
notices = [root / 'vendor' / 'README.md', root / 'vendor' / 'lame' / 'NOTICE.txt', root / 'vendor' / 'lame' / 'LGPL-3.txt', root / 'vendor' / 'lame' / 'GPL-3.txt', V / 'rnnoise' / 'COPYING-rnnoise.txt', V / 'rnnoise' / 'LICENSE', V / 'signalsmith-stretch' / 'LICENSE.txt', V / 'basic-pitch' / 'LICENSE', V / 'soundfont2' / 'LICENSE', V / 'libflac' / 'LICENSE', V / 'libflac' / 'COPYING.Xiph']
html = html.replace('</body>', '<script type="text/plain" id="licences">\n' + '\n\n'.join(f'==== {f.relative_to(root)} ====\n' + f.read_text(errors='replace').replace('</script', '<\\/script') for f in notices) + '\n</script>\n</body>', 1)
# the desktop shortcut compares this to find the newest copy, and the menu shows it
built = datetime.datetime.now(datetime.timezone.utc)
html = html.replace('<title>Phantascope</title>', f'<meta name="phantascope-built" content="{built:%Y%m%d%H%M}">\n<title>Phantascope</title>', 1)
(root / 'dist').mkdir(exist_ok=True)
(root / 'dist' / 'Phantascope.html').write_text(html)
print('wrote dist/Phantascope.html', len(html), 'bytes')
