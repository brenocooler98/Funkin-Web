# Funkin Web

An unofficial Friday Night Funkin' engine for the browser, written in plain HTML, CSS and JavaScript, with a renderer core in Rust. The compiled WebAssembly file is in the repository, so running the site needs no build step and no dependencies.

It reads the same data files as the original game (characters, stages, note styles, levels, charts) and rebuilds its behaviour: scoring, health, camera events, stage effects, Adobe Animate characters, menus and results.

## What is included

- Title screen, Story Mode, Freeplay, Options, Credits and Results
- Tutorial, Weeks 1 to 7, Weekend 1 and the LE SSERAFIM collab, with the Easy, Normal, Hard, Erect and Nightmare charts
- Character Select with Boyfriend and Pico, each with their own Freeplay, results and game over
- The Pico mixes and the Boyfriend mixes
- Keyboard and touch controls, always in landscape, even when the phone is held upright
- The original Freeplay: albums, difficulty stars, song filters, favorites, ranks and the idle DJ scenes
- The sticker transition when leaving a song
- The original Options menu: Preferences, Controls and Lag Adjustment with calibration and test modes
- Installable as an app on phones and computers
- Offline mode: download single weeks or the whole game from the Options menu
- The original cutscenes: videos with subtitles, dialogue and in-game scenes
- Mobile Options with the original Arrows and Four Lanes hitboxes, and switches to hide the hitbox and the pause button
- An update screen when a new version of the site is published
- Stage shaders from the original: rain, rim lighting, color grading, sky overlay and lightning
- The original mobile main menu on touch screens, with the Options and Back buttons and the gyroscope pan
- Scores and ranks saved in the browser

Not included yet: the rank animation in Freeplay and the chart editor.

Cutscene videos use the original files, so they depend on the formats that the browser supports. When one can't play, the game goes straight to the song. Safari does not play the Week 7 videos.

## Run it

ES modules need a web server, so opening `index.html` directly does not work.

```
git clone https://github.com/brenocooler98/Funkin-Web
cd Funkin-Web
npx serve
```

To publish it, open the repository settings, go to Pages and deploy the `main` branch from the root folder.

## Install as an app

Open the published site and choose Install App in Options. On iPhone and iPad, open the Share menu and tap Add to Home Screen. Browsers only allow this over HTTPS or on `localhost`.

The installed app opens without a connection. It saves the menus by itself. To play songs offline, open Options, Offline Mode and download the weeks you want. Selecting a downloaded week removes it.

## Controls

| Action | Keys | Touch |
| --- | --- | --- |
| Notes | D F J K or arrows | Four columns |
| Menus | Arrows or WASD, Enter, Escape | Tap and swipe |
| Pause | Enter, Escape or P | Pause button |
| Instant retry | R | |
| Volume | Minus, equal and 0 | |
| Fullscreen | F11 | |
| Debug display | F3 | |

In Freeplay, `Q` and `E` change the song filter `F` marks a favorite and `Tab` opens Character Select. On touch, tap the letters, hold the selected song and tap the DJ.

Every key can be changed in Options, Controls.

## Assets

The art, music and charts belong to The Funkin' Crew Inc. and their license does not allow redistribution, so this repository does not contain any of them. The engine downloads each file from the official [Funkin.assets](https://github.com/FunkinCrew/Funkin.assets) repository when it is needed and keeps it in the browser cache.

To work offline, clone that repository into an ignored `assets` folder and add `?assets=local` to the address:

```
git clone https://github.com/FunkinCrew/Funkin.assets assets
```

`data/manifest.json` pins the asset version. Update it with `node tools/build-manifest.mjs`.

## Rendering

Each frame, the Rust code in `rust` joins the sprites into a few batches and WebGL 2 draws them. Color effects run in the shader. Browsers without WebGL 2 or without a graphics card use the Canvas renderer. The Advanced debug display shows which one is active, and `?renderer=gpu` or `?renderer=canvas` forces one.

After changing the Rust code, rebuild it. This needs Rust with the `wasm32-unknown-unknown` target, and uses `wasm-opt` when it is installed:

```
cd rust && cargo test && cd ..
./tools/build-wasm.sh
```

After adding or removing a JavaScript file, run `node tools/build-preload.mjs` to update the preload list in `index.html`.

## Structure

| Folder | Contents |
| --- | --- |
| `rust` | Draw batching, culling and color math, compiled to `wasm/engine.wasm` |
| `js/engine` | WebGL and Canvas renderers, sprites, Animate atlases, audio, input, tweens |
| `js/data` | Save data, songs, levels and characters |
| `js/play` | Gameplay, strumlines, characters, events |
| `js/play/stages` | Scripted behaviour of each stage |
| `js/play/characters` | Scripted behaviour of each character |
| `js/play/songs` | Scripted behaviour of each song |
| `js/play/cutscenes` | Videos, dialogue and in-game cutscenes |
| `js/states` | Menus, loading and results |

## Credits

Friday Night Funkin' is made by [The Funkin' Crew Inc.](https://github.com/FunkinCrew/Funkin) and its source code is licensed under Apache 2.0. The Animate atlas renderer follows [flixel-animate](https://github.com/MaybeMaru/flixel-animate). This project is not affiliated with The Funkin' Crew.
