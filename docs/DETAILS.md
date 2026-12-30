# How Phantascope works

## The rooms

You make sounds first and put them together at the end, and the rooms run in that order.

Make (these show the *shelf*, every sound and score you have made):

- **Sound lab** – the heart of Phantascope, described below.
- **Score** – a piano roll with ten instruments and note transforms. Seven instruments are recordings
  of real ones and three are synthesized. *Play live* plays them from the computer's keys or a MIDI
  keyboard, and records notes, or a guitar or voice, over the score. *With the song* plays every other part around the open one, while listening
  and while recording; after an edit only the open part is mixed again. Scores open from and save to MIDI files.
  *Click adds* writes whole chords in the key, and *Other parts* shows the rest of the song's notes behind the open one.

Finish (these show the timeline; sounds not placed yet wait above it):

- **Arrange** – drag sounds in, import recordings, move, trim, fade, split; a video that
  plays in step; markers and a spotting list; microphone recording against picture, round a *Loop* if one is on, one take each time; and a
  repair bench (noise, hum, stretch, pitch, speed, phone, wall, radio).
- **Mix** – per-track tone, compression, ducking under dialogue, pan, and a shared
  room; eleven effects in any order, one of which is a formula you write; stereo or
  5.1 surround, with a headphone preview; group and master faders; volume lines.
- **Lights** – patterns that follow the music, for LED grids, strips, and rings, this screen, another one, or a video.
  A *look* stacks up to six patterns, and any slider can be moved by the bass, the claps, the beat, and so on. *Pattern maker*
  crosses two shapes and says which notes light which places; *Formula* is the same thing written as math. A *theme* sorts looks into
  quiet, steady, and big parts and picks between them by weighing each bar of a song against the rest, so it needs no setting up
  for a new song. A *show* places looks along one song by hand. Lights talk to WLED by Adalight over USB or DDP over a WebSocket.
  Flashes of the whole panel are held to three a second unless that is switched off, and a power limit caps the current.
- **Export** – loudness to ITU-R BS.1770, a true-peak limiter, 48 kHz 24-bit WAV,
  stems that add up to the mix, a cue sheet, and a spotting list. 5.1 files are ordered
  L R C LFE Ls Rs, with an optional stereo fold-down. Files past 4 GB are RF64.

In the code, a sound that is on the shelf but not on the timeline has `loose: true`.

Outside plugins (VST, AU) cannot be loaded, because browsers do not allow it.

## Look

Five looks (Velvet, Fog, Tide, Moss, X-ray) are sets of variables at the top of
`style.css`. Surfaces are soft; anything you read sound from is a dark "well", with its
own `--c-` colors. The typefaces in `fonts/` are Nunito and Young Serif (SIL OFL 1.1).

## Logo

`logo/` holds the mark, the full logo for dark and light backgrounds, an app icon, and a
favicon. The name comes from a spinning toy of the 1830s: a disc with slots in its rim that
made still pictures move. Here the picture on the disc is a pair of sound waves, and in the
header they roll while something plays. The official colors are Dusk (`#ffe9c9`, `#ff8f6b`,
`#8f7bff` on `#1d1533`); the app swaps in a matching set for each look. The lettering is
Young Serif (SIL OFL 1.1), converted to outlines.

## Code

- `dsp.js` – all sound making, run in a Web Worker: engines, pictures, score, repairs.
- `mix.js` – the mixer graph (one builder for playback and export), effects, meter, limiter,
  resampler, WAV writer. Export runs the last four in workers, in 30-second pieces.
- `midi.js` – reading and writing MIDI files.
- `vendor/` – other people's code, each under its own license. See its README.
- `tools.js` – drives the tools in `vendor/tools`. `build.py` packs each with it, compressed, into `vendor/tools.js`,
  and the page unpacks one into its own worker the first time it is wanted.
- `windows/` – the script that adds a desktop shortcut.
- `app.js` – the timeline, the Sound lab, saving. `suite.js` – the other rooms.
- `lights/` – the Lights room: `sound.js` hears tempo, beats, and bands, `patterns.js` draws, `engine.js` mixes and sends,
  `themes.js` chooses, `room.js` is the screen. Formulas are parsed, never run as code.
- `instruments/` – the recorded notes, one MP3 per instrument, and `map.json`, which says where each note
  starts, how far out of tune it is and where it loops. `audio.js` is made from them by `build.py`.
- `examples.js` – the examples, built from the same parts a person would use. Their recordings
  are in `examples/audio`; `examples/audio.js` is made from them by `build.py`.
- `build.py` – inlines everything into `dist/Phantascope.html`.
- `tests/` – see the front page for how to run them.
- Browser storage still uses the app's first name, `eidolon`, so that early work is found.

## What the Sound lab does

- **Layers** – stack any number of engines:
  - *Swarm* – detuned partials (random cluster, harmonic, golden-ratio, or prime spacing)
  - *Endless* – Shepard–Risset glide that falls or rises forever
  - *Attractor* – voices riding a Lorenz or Rössler orbit, diverging from unison
  - *Resonator* – struck and bowed modal bodies (bar, membrane, bell, plate)
  - *Bifurcation* – the logistic map swept from tone through subharmonics into noise
  - *Automaton* – a Wolfram cellular automaton switching partials on and off
  - *Harmonograph* – pendulum figures; the two axes go to the two ears
  - *Orbit* – pick a point on the Mandelbrot map; its orbit is the waveform
  - *Whisper* – wordless mouths: breath and murmur through drifting vowels
  - *Heartbeat* – two thumps a beat, which can race or falter
  - *Reverse* – your own clip played backwards, with tape-style speed
  - *Stretch* – your own recording (or the current mix) smeared up to 400×
- **Pictures** – embeds one picture, or a whole sequence laid along the sound,
  in the spectrogram. *Glow* makes the picture
  sound; *Carve* cuts its shape out of the layers. *Tuned* snaps it to a scale
  so it rings as a chord, *Breath* moves it from tones to whisper, *Smear*
  lets it ring on, *Chime* strikes it like small bells. Drag the dashed box on the spectrogram to place it.
- **Paint** – draw straight onto the spectrogram. *Brush* adds sound, *Cut*
  removes it (including from the embedded image), *Erase* rubs strokes out.
  *Throat* gives strokes overtones,
  breath and a growl, like an animal. Hold Shift for a level line; Ctrl+Z undoes a stroke.
- **Automation** – the small ∿ beside a slider opens a lane under the
  spectrogram where you draw how that setting changes over the sound.
- **Reveal** – load any audio file (or the current mix) and watch its
  spectrogram develop left to right as it plays, showing whatever is hidden in it.
  Zoom, pan, *Fit to picture*, black point, and contrast help it sit nicely.
- **Length** – a sound can run up to five minutes and knows where it starts in
  the film, so timecodes and a reversed narration clip carry on from sound to
  sound. Scroll to zoom the timeline. *Export stems* writes the layer bed and
  the pictures as separate files; *Loudness: keep fixed* stops level jumps
  between sounds.
- **Project file** – *Save project* keeps everything, recordings, and video included, in one
  `.phantascope` file. Work is also kept in the browser between visits, with up to twelve
  earlier versions.
- **Words and Mirror** – typed words become a picture; Mirror flips a picture
  so it reads correctly when the sound is played backwards.
- **Scope** – draws left against right while the sound plays.
- **Sample pictures** – a dozen drawn-in-code pictures to hide (skull, moth,
  hand, dead tree, a new sigil every click, and more).
- **Séance** – rolls random layers and settings for the current sound and gives
  the result a name. *Bring it back* undoes it.
- **Shape spectrum** – an FFT editor under the picture. Click to add a bell,
  drag up to boost or down to cut, scroll to change its width; *Shift* moves
  every frequency by a fixed number of hertz.
- **Views** – the view button cycles log, linear, and waveform; the scope has
  Figure, Wave, Spectrum, and Delay modes.
- **Margin notes** – the small † beside a name opens the math behind it.
- **Arrangement** – sounds sit on tracks in Arrange and Mix. Drag them in time
  or onto another track, overlap them, set each one's level; *Play all* plays
  the whole arrangement and *Export mix* mixes it to one WAV. Each sound
  remembers its own editor view.
- **More engines** – Wind, Bell (FM), Pulse (Euclidean rhythm), Crackle
  (Poisson clicks) and Clip (your own audio played forward). Clip, Reverse
  and Stretch can record straight from the microphone.
- **Tape wear** – wow, flutter, age, dropouts, and hiss on the finished sound.
- **Undo** – Ctrl+Z / Ctrl+Shift+Z for everything except paint, which has its
  own undo while a paint tool is selected.
- **Ready-made curves** – an automation lane can be filled with a rise, a
  swell, a drunk walk, or the outline of the selected picture.
- **Guide** – the Guide button (or the ? key) opens a searchable how-to by
  task, with *Show me* links that point at the control, and a short tour.
- **Room / Output** – reverb, drive, width, fades. Export 24-bit WAV.
- Scenes save to a small JSON file (loaded recordings are not included).
