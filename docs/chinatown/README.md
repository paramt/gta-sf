# Chinatown · 華埠

Open **Bayline-Chinatown.html** in a desktop browser with WebGL 2 and hardware acceleration. The file contains the whole city and game sound effects. The radio and venue music are disabled. A fresh profile opens on Grant in the rain. Existing profiles keep their saved weather and time of day.

## A route through the neighborhood

1. Search **Dragon Gate** in **M** and choose **Travel**. Drive through the middle arch. Look up at California Street for the two pagodas. Three presses of **C** move the camera into the driver’s seat.
2. Press **P → Explore Chinatown**. The arrows and the square bracket keys cycle through twelve camera positions. **Y** changes the time of day, **B** changes the weather, and **H** hides the controls. **Enter** saves a photo.
3. Choose **Walk here** in free roam to leave the vehicle nearby and continue on foot. Walk the length of Ross Alley to see the murals and the fortune cookie workshop. For a quieter view, try the games under the trees at Portsmouth Square.
4. From anywhere outdoors, use **M**, search for a stop, then choose **3D**. Search accepts English names and the Chinese captions shown on the tour, including **花園角** and **天后廟街**.

![The two pagodas at Grant and California, seen from above](roofs.jpg)

## How it was built

Three Blender exports supply the arch and lions, the two pagodas and Old Saint Mary’s Cathedral, and the smaller street and garden furniture. The corner buildings use DataSF footprints 7662, 4867 and 2205. The city renderer streams the new street façades by block. It draws signs and illustrated rooms on local texture atlases. The room views shift with the camera.

The directory places 445 storefront sections on 250 buildings and gives 202 of them projecting signs. On Grant, Waverly and Ross, 291 lanterns hang from 63 curved cables. Pedestrian routes sample both curbs around the shop displays and lampposts. The game adjusts the width and alignment of upper Grant and Ross Alley to fit the buildings. The pedestrian bridge at Portsmouth Square crosses over the drivable roadway on Kearny.

The scene combines different eras and fictional neighbors. The shop displays, chess games and bridge are scenery. The new storefronts have no playable interiors. The plaza is an interpretation of the older layout. For the real project, see [SF Recreation and Parks](https://recpark.sf.gov/1166/Portsmouth-Square-Improvement-Project).

![A game of xiangqi at Portsmouth Square](chess.jpg)

The models draw on the [Chinese Historical Society of America walking map](https://chsa.org/wp-content/uploads/2022/08/CHSA-ChinatownWalkingTourMap.pdf), [photographs of Dragon Gate](https://commons.wikimedia.org/wiki/Category:Dragon_Gate,_San_Francisco) and [Phil Pasquini’s dragon lamp photographs](https://www.philpasquini.com/dragon-lamps.html). The [Portsmouth Square Garage neighborhood guide](https://www.portsmouthsquaregarage.org/visiting-chinatown.zh-hant) helped with the Chinese street names. See the [survey credits](../../public/notices.txt) for the city data.

## Rebuild and compare

The exported models are in `public/models`. To regenerate them, run the following from the repository root with Blender 5.3 on your path.

```sh
for model in ctgate cttowers ctstreet
do
  blender -b --factory-startup --python-exit-code 1 -P "tools/$model.py"
done
npm run chinatown
npm test
```

[Open the comparison](index.html) locally. The twelve pairs use the same in-game camera, time and weather at 1280 × 720. The earlier frames come from the North Beach build before this neighborhood pass. Traffic and pedestrian positions can vary. Drag the divider, use the arrow keys or choose **Before** and **After**. A link to [Ross Alley](index.html#ross) opens that pair directly.

The capture tool uses Playwright with desktop Chrome. The live camera starts a loopback server. The offline check disables networking and tests the packaged game, the tour and the comparison controls. Set `LDR=1` to test the standard color fallback or `PROFILE=1` to inspect the rendering passes.

```sh
OUT=/tmp/ct WIDTH=1280 node tools/chinatown.mjs dragon jewels cathedral steam clay waverly square stockton ross cookie lounge hill
OUT=/tmp/ct WIDTH=1920 FRAMES=148 node tools/chinatown.mjs drive wetdrive
OUT=/tmp/ct node tools/chinatown.mjs --offline --compare
```

## Record the film

The film uses fifteen shots from the running game, including three drives with the vehicle controls. The capture script advances the world at a fixed 30 frames per second. The silent H.264 export needs FFmpeg with libx264. The proof run saves three sample frames per shot.

```sh
OUT=/tmp/ct-proof WIDTH=960 node tools/chinatown.mjs --proof
OUT=/tmp/ct-film WIDTH=1920 node tools/chinatown.mjs --film
cp /tmp/ct-film/Chinatown.mp4 Bayline-Chinatown.mp4
```

The standalone HTML and MP4 are local build outputs and are ignored by Git.
