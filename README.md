<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="logo/logo-on-dark.svg">
    <img src="logo/logo-on-light.svg" alt="Phantascope" width="420">
  </picture>
</p>

<p align="center">A free sound studio in a single web page.<br>Make sounds from mathematics, hide pictures inside them, write, and record music, and mix it all together.</p>

![Two charts of frequency against time. The first holds drawings of stars, a cat on a crescent moon, a cloud, and a shooting star. The second is the spectrogram of the finished sound, with the same drawings in the same places](docs/picture-to-sound.jpg)

The cat, the moon, and the stars in the lower chart are not decoration. They are the sound: each one is
drawn in time and pitch, and anyone who opens the audio in a spectrogram viewer will find it.

> [!WARNING]
> **Phantascope is experimental.** It is tested automatically, but parts of it have had little use by real people so far,
> above all with real microphones, instruments, LED panels, and long projects. Expect bugs and changes. Save your project
> to a file often, and keep copies of recordings you care about. It comes with no warranty.

There is no generative AI in Phantascope. Every sound comes from an equation, a recording, or a brush stroke,
and from what you decide to do with it. Two tools, *Voice* and *Turn into notes*, use small trained networks
to listen to your recordings. They never make sound.

## Try it

1. Download [`dist/Phantascope.html`](dist/Phantascope.html).
2. Open it in your browser.
3. Click **Examples** and pick one.

For a desktop shortcut on Windows, use **Code → Download ZIP** above, extract it, and run `Add desktop shortcut.bat` in the
`windows` folder. This is new and has not been tried on many computers. After that, download a newer
`Phantascope.html` and the shortcut finds it in Downloads by itself.

That one file is the whole program. There is nothing to install and no account, it works offline, and your
sounds never leave your computer.

## What you can do

- **Hide pictures and words in sound**, then watch them develop as the sound plays.
- **Build sounds from mathematics**: pendulums, chaotic orbits, the Mandelbrot set, cellular automata, bells, wind, and more.
- **Paint sound** straight onto the spectrogram, and give the strokes a throat so they sing.
- **Draw curves** so that almost any setting changes over time.
- **Write or play music** with a recorded grand piano, strings, harp, drums, and more, using your mouse, your computer keys, or a MIDI keyboard.
- **Record guitar or voice** over what you wrote, with a tuner and loop recording, and swap scores with other music software as MIDI files.
- **Repair recordings**: remove hum and noise, keep only the voice, stretch time, change pitch.
- **Turn a guitar, a hum, or a melody into notes** you can edit and give to another instrument.
- **Add instruments** by opening SoundFonts (`.sf2`).
- **Design a light show** for your music: stack patterns, invent new ones from shapes or formulas, and build themes that suit any song. Play it on LED panels (WLED, by USB or Wi-Fi), another screen, or in a video.
- **Mix and export** a song, a podcast, or a whole film against its picture, in stereo or 5.1, at the right loudness, with stems, as WAV, FLAC, or MP3.

Curious about the math? Click the small dagger (†) beside a name. Lost? Click **Guide**.

| Hiding a cat on the moon | Hiding a whale and friends |
|---|---|
| ![The Sound lab, showing stars, a cat on a crescent moon, a sleepy cloud, and a shooting star hidden in a sound](docs/sound-lab.jpg) | ![The Sound lab with a whale, a jellyfish, and three fish hidden in a sound](docs/whale.jpg) |
| **Writing a canon** | **Mixing it** |
| ![The Score room with a piano part](docs/score.jpg) | ![The Mix room with four tracks playing](docs/mix.jpg) |

**Designing a light show**

![The Lights room playing a blue pattern in time with a song](docs/lights.jpg)

## Browsers

Phantascope is tested in Chromium (the engine in Chrome and Edge) and Firefox. It works best on a computer; a phone
screen is small for this much.

## Changing it

It is plain JavaScript with no framework. Open `index.html` to run it from source.

```bash
python3 build.py
```

That makes `dist/Phantascope.html` again. To run the tests, which need [Node.js](https://nodejs.org):

```bash
npm install && npx playwright install chromium
```

```bash
npm test
```

[How Phantascope works](docs/DETAILS.md) describes every part and where to find it in the code.

## License

[MIT](LICENSE), © 2026 Lola Rosa Martinez. Use it, change it and share it, for anything.

MP3 files are written by [LAME](https://lame.sourceforge.io), which is free software under its own license, the LGPL.
It is kept apart in [`vendor/`](vendor/README.md), with the other free software Phantascope is built on: [RNNoise](https://github.com/xiph/rnnoise)
(voice), [Signalsmith Stretch](https://signalsmith-audio.co.uk/code/stretch/) (time and pitch), [Basic Pitch](https://github.com/spotify/basic-pitch) by Spotify
(sound to notes), [soundfont2](https://github.com/Mrtenz/soundfont2) and [libFLAC](https://xiph.org/flac/).

The typefaces, Nunito and Young Serif, are under the [SIL Open Font License](fonts/). The voice, rain, and clock in
the examples, and the notes of the recorded instruments, are free recordings by other people, who are thanked in the
credits for the [examples](examples/CREDITS.md) and the [instruments](instruments/CREDITS.md).
