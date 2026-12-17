# North Beach

[Compare thirteen storefront views and browse the building directory](storefronts.html). The guide links photos, planning records and notes on the architectural details. **M** opens the game’s search. Try **Condor Club**, **Molinari** or **City Lights**, then choose **3D**.

Open **Bayline-North-Beach.html** on Columbus Avenue. A fresh profile starts on a clear night. With an existing save, press **Esc** and choose **Sunset** or **Night**. Click or press **Shift** to enable sound. **V** mutes the game.

## After dark

Press **F** to step out, then **C** for eye level. Listen for a passing car as you walk toward the band at The Stinking Rose. Nearby you can hear the rapper and the bass together. Farther down the block, the bass carries. The trunk speakers and lighting respond to the recording's low frequencies.

Most cars with loud stereos ride normally. At most one moving car in the entire traffic pool has hydraulics. At a crawl or a stop it can make a short front lift and settle, with a long pause between lifts. Parked cars stay level.

To see the club lines, press **P → Explore North Beach** and use **[** or **]** to reach **Broadway Marquee**. Choose **Walk here** to leave the paused photo view and hear the street again. The seven stops also include Club Fugazi, Tosca Cafe and The Saloon. Search for a venue with **M** to jump straight to its **3D** view.

![The Broadway marquees at night](fronts/broadway.jpg)

The scene has 18 roped entrances and 10 stages. Lines follow the modeled door positions. Shorter waits form at food counters and the wine bar. Nearby groups share a budget of 224 visible guests, separate from the moving pedestrians and cyclists. Most walkers change into one of eight summer outfits. On the sidewalk friends talk in pairs, check phones, cheer and dance. The acts and guest lists are fictional.

![The trio under the red awning of The Stinking Rose](fronts/garlic.jpg)

## Street music

All seven tracks are full recordings under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The credits also appear under **Esc → Controls → North Beach music**. Each recording is downmixed to mono, level adjusted and MP3 encoded. The game positions each source in stereo. Music fades with distance, sounds muffled inside a car and goes quiet in daytime. The offline edition omits the separate Bay FM radio broadcast.

| Where | Artist | Recordings |
| --- | --- | --- |
| Sidewalk stages | Kevin MacLeod (incompetech.com) | [On the Cool Side](https://incompetech.com/music/royalty-free/index.html?Search=Search&isrc=USUAN1100124), [Just As Soon](https://incompetech.com/music/royalty-free/index.html?Search=Search&isrc=USUAN1100185), [Off to Osaka](https://incompetech.com/music/royalty-free/index.html?Search=Search&isrc=USUAN1100128) |
| Club doors | Kevin MacLeod (incompetech.com) | [Cut and Run](https://incompetech.com/music/royalty-free/index.html?Search=Search&isrc=USUAN1100851), [Ethernight Club](https://incompetech.com/music/royalty-free/index.html?Search=Search&isrc=USUAN2100002) |
| Car stereos | Kellee Maize and J. Glaze Productions | [I Insist (J. Glaze Remix)](https://freemusicarchive.org/music/Kellee_Maize__J_Glaze_Productions/The_Remixes/I_Insist_J_Glaze_Remix/) |
| Car stereos | Kellee Maize | [In Tune – Remix 2](https://freemusicarchive.org/music/Kellee_Maize/The_Remixes/In_Tune_-_Remix_2/) |

The bands move at each track's tempo. The animation approximates the playing, and some recordings include instruments beyond the three on stage. Car stereos have a 9 dB low shelf at 120 Hz. A shared compressor controls peaks when several sources play together. [Crowd and table sounds](../../tools/sidewalk.mjs) play separately.

The game already includes the encoded audio. To reproduce the files, run `node tools/night-sets.mjs` to list the source pages and expected filenames. Save the original MP3 downloads under those names in a separate directory, then run `node tools/night-sets.mjs /path/to/masters` with FFmpeg installed. The [encoder](../../tools/night-sets.mjs) checks each master against the source release. The two Free Music Archive recordings are the 2016 uploads tagged CC BY 4.0.

## The drive

Drive northwest across Green Street toward Washington Square. Turn right on Union to reach the park. For the skyline, turn around on Columbus and head southeast toward the copper dome at Kearny.

![Columbus Avenue in the rain](arrival.jpg)

The map search offers **3D** views for North Beach, Washington Square, Saints Peter and Paul Church and the Sentinel Building. Press **P** for the free camera, **Y** to change the time in photo mode, **B** for weather and **H** to hide the overlay.

![Columbus and Kearny at sunset](sentinel.jpg)

## What the street model represents

The district uses Bayline’s existing survey, terrain, building footprints and traffic simulation. The Blender landmarks replace the generic shells for DataSF footprints 1265 and 46496. The other façades retain their surveyed walls. The directory matches 331 modeled frontages to 165 buildings by ID and wall orientation. The projecting neon signs, upper sashes, Italian flags, overhead lights and café seating follow those walls and the street grade.

The street combines several eras. The historic neon on Broadway is intentional. Of the 331 entries, 191 use a direct photo study, 56 continue another face of a building, 30 show a historic appearance, 51 are estimates and 3 use a nearby location. The [directory](storefronts.html#directory) includes 319 entries with photo links. The twelve remaining entries cite a district survey, business record or branding reference. Some links show earlier tenants, adjoining windows or interiors. The guide flags entries with no verified photo. No reference photography is used as a texture. The shop windows use illustrated rooms with parallax. The new storefronts are scenery and have no enterable interiors. The planting beds, pedestrians, café layouts and transit service are artistic approximations. The scripts for the landmarks include their architectural references. See the [city data credits](../../public/notices.txt) for the underlying survey.

## Rebuild and compare

Run `node tools/storefronts.mjs` to refresh the guide data after changing any shop entry. The paired images in `fronts/` are in-game captures. The earlier edition, movies and original [district comparison](index.html) predate this storefront survey.

The game includes exported models and sound files. To regenerate them from the repository root, put Blender 5.3 and FFmpeg with libmp3lame on the path.

```sh
for model in northchurch northpark northsentinel northtrim nightwear northcruiser northstage
do
  blender -b --factory-startup --python-exit-code 1 -P "tools/$model.py"
done
npm run north-beach
npm test
```

Open [the comparison viewer](index.html) locally. Each pair uses the same camera position, lens, time and weather at 1280 × 720. Traffic can differ between runs. Choose a thumbnail and drag the divider, or click **Before** and **After** to see each frame in full.

The capture tool uses Playwright and desktop Chrome. It starts its own loopback server for live renders. The offline check opens the packaged file with network access disabled. Set `LDR=1` to exercise the standard color fallback. Set `PROFILE=1` to inspect triangles by pass.

```sh
OUT=/tmp/nb WIDTH=1280 node tools/north-beach.mjs square park green sunset night rain
OUT=/tmp/nb WIDTH=1920 FRAMES=148 node tools/north-beach.mjs drive wetdrive
OUT=/tmp/nb WIDTH=1920 FRAMES=153 node tools/north-beach.mjs --nightlife
OUT=/tmp/nb node tools/north-beach.mjs --offline --compare
```

## Record the tour

The storefront cut follows nine locations from daylight to the Broadway marquees at night. It is silent. To render it in 1080p, run `OUT=/tmp/nb-film WIDTH=1920 node tools/north-beach.mjs --film --storefronts`.

The tour captures the game canvas on a fixed 30 Hz clock with traffic and character animation active. The driving shots use the normal controls and cameras. Use `--proof` for three sample frames per shot. MP4 export requires FFmpeg with libx264. The original tour writes a silent `North-Beach.mp4`. Add `--nights` for `North-Beach-Nights.mp4`, an eight-shot tour with a stereo mix of the crowd, bands and car stereos. The mixer uses each camera frame's listener and source positions. It leaves out the engine and radio. The MP4 metadata and a matching credits text file identify the music used. Keep those credits with the video.

```sh
OUT=/tmp/nb-proof WIDTH=960 node tools/north-beach.mjs --proof
OUT=/tmp/nb-film WIDTH=1920 node tools/north-beach.mjs --film
OUT=/tmp/nb-film WIDTH=1920 node tools/north-beach.mjs --film --nights
```
