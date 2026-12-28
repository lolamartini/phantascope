# Other people's code

- `lame/` – [lamejs](https://github.com/shijinyu/lamejs) 1.2.7 (`@breezystack/lamejs` on npm), a JavaScript version of
  the [LAME](https://lame.sourceforge.io) MP3 encoder. It is unchanged, and is used only to write MP3 files. It has its own licence,
  the [LGPL 3](lame/LGPL-3.txt), which is separate from Phantascope's. To use another version, replace
  `lame/lamejs.iife.js` and run `python3 build.py`.

In `tools/`, each with its licence:

- `rnnoise/` – [RNNoise](https://github.com/xiph/rnnoise) by Jean-Marc Valin, Mozilla and Xiph (BSD), in the build by
  [Jitsi](https://github.com/jitsi/rnnoise-wasm) 0.2.1 (Apache 2.0). *Voice.*
- `signalsmith-stretch/` – [Signalsmith Stretch](https://github.com/Signalsmith-Audio/signalsmith-stretch) 1.3.2 by Geraint Luff (MIT). *Stretch* and *Pitch.*
- `basic-pitch/` – [Basic Pitch](https://github.com/spotify/basic-pitch-ts) 1.0.1 by Spotify, with the parts of
  [TensorFlow.js](https://github.com/tensorflow/tfjs) 4.22.0 it needs (both Apache 2.0). *Turn into notes.* The two are bundled into one file from `entry.js`
  with esbuild; Basic Pitch's MIDI writer is left out.
- `soundfont2/` – [soundfont2](https://github.com/Mrtenz/soundfont2) 0.5.0 by Maarten Zuidhoorn (MIT). Reads `.sf2` files.
- `libflac/` – [libflac.js](https://github.com/mmig/libflac.js) 5.6.0 (MIT) with libFLAC by Xiph (BSD). FLAC export.
