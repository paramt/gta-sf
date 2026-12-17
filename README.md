# Bayline · San Francisco

[Play Bayline](https://param.me/gta-sf/) in your browser. You can also start in [Chinatown](https://param.me/gta-sf/#chinatown) or [North Beach](https://param.me/gta-sf/#north-beach).

Open **Bayline-Streets.html** in a desktop browser with WebGL 2 and hardware acceleration. This offline edition includes the street surveys, house editor and game sound effects. It omits the radio broadcast. To build it from source, run `npm ci` and `npm run streets`. For development, run `npm run dev` and open the Vite URL.

Choose **Esc → Graphics** to change the rendering preset. **Max FPS** is the default. It draws the street scene with up to 1280 × 720 pixels at the window's aspect ratio, smooths edges during the final pass and refreshes shadows and reflections less often. **Balanced** increases resolution and adds multisample antialiasing. **Quality** restores the original 2.6-megapixel limit and full-rate shadows and wet pavement reflections. Photo mode and interiors use Quality automatically. Your display and browser determine the maximum visible frame rate.

![Russian Hill looking north along Hyde Street](docs/russian-hill.jpg)

## Dogpatch

Open **Bayline-Dogpatch.html** on 22nd Street, facing Dogpatch Saloon across the T Third tracks. Press **P → Explore Dogpatch** to visit 22 stops, including the Pelton cottages, Crane Cove Park, Pier 70 and Minnesota Street Project. **Walk here** takes you to the sidewalk. Use **M → Travel → Dogpatch** from elsewhere in the city or append `#dogpatch` to the development URL.

Run `npm run dogpatch` to build the offline edition. [Compare fourteen matched views](docs/dogpatch/index.html) or [browse the street references and capture notes](docs/dogpatch/README.md).

![Dogpatch Saloon at Third Street and 22nd](docs/dogpatch/after/saloon.jpg)

## Chinatown

Open **Bayline-Chinatown.html** for the Grant Avenue start. A fresh profile opens on a rainy night. Press **P → Explore Chinatown** to visit twelve viewpoints. Use the arrows or **[** and **]** to move between them, then choose **Walk here** to step onto the street in first person.

For a drive through the arch, open **M**, search **Dragon Gate** and choose **Travel**. Drive north past the cable tracks at California Street and the rows of lanterns on the way to Broadway. In the regular game use **M → Travel → Chinatown**. In development, append `#chinatown` to the Vite URL.

Run `npm run chinatown` to build the offline edition. [Compare twelve views](docs/chinatown/index.html) in a local browser or see the [tour, modeling and capture notes](docs/chinatown/README.md).

![The gate and the lanterns along Grant Avenue in the rain](docs/chinatown/after/dragon.jpg)

## North Beach

[Compare the new storefronts and browse the photo references](docs/north-beach/storefronts.html). Search by name with **M**, then choose **3D** to see a business at street level.

Open **Bayline-North-Beach.html** on Columbus Avenue. A fresh profile starts on a clear night across from a sidewalk band. Click or press **Shift** to hear the jazz bands and passing cars playing bass-boosted rap. The track credits are under **Esc → Controls → North Beach music**. Saved profiles keep their settings. Use **Esc** to pick **Sunset** or **Night**, **B** to cycle the weather and **V** to mute. The regular game also has **M → Travel → North Beach**. In development, append `#north-beach` to the Vite URL.

Press **P → Explore North Beach** to visit seven stops. Use **[** and **]** to find the line at Broadway Marquee or the trio at The Saloon, then choose **Walk here** to resume play and hear the set. Run `npm run north-beach` to package the offline edition with bands, car stereos and street sounds. It omits the Bay FM broadcast. [Explore the nightlife and production notes](docs/north-beach/README.md) or [compare six street views](docs/north-beach/index.html) in a local browser.

![The storefronts and sidewalk stage along Columbus at night](docs/north-beach/fronts/garlic.jpg)

## A first drive

You start above the bay on Hyde Street. Press **E** to take the Golden Gate Run, or head downhill on your own. The car drives on the right. Slow down for the turn onto Bay Street. Use **R** to recover after a bad landing.

For a different view, open **M**, choose **Travel**, and pick **Golden Gate**. Press **C** three times for the driver’s seat. Use **Esc** to change the light to sunset. The mirror shows the road behind you. Rain turns on the wipers.

![Golden Gate at sunset](docs/golden-gate.jpg)

## Ride in a Waymo

Both the Jaguar I-PACE and Ojai are passenger-only. At the Russian Hill start, press **F** to leave your car and walk about 30 meters downhill on the left side of Hyde Street. Look for the white Ojai with a roof sensor.

Press **E** or **F** beside a parked or passing Waymo in free roam. Enter an address such as **710 Steiner Street**, search for a landmark or intersection, or choose your current GPS pin. Select the result, review the route and estimated time, then choose **Start ride**. For a quick trip from that first Ojai, try **Hyde & Lombard**.

The car follows the street network through simulated traffic and lets you out by the nearest reachable curb. Press **E** to change destinations, **F** to end early, or **M** to see the remaining route. For longer trips, tap **1×** on the ride panel to cycle through **4×**, **8×** and normal time. The estimate adjusts to the selected speed. Traffic can add delays.

![Waymo route preview from Hyde Street to 710 Steiner Street](docs/waymo-route.jpg)

![The Ojai on the left and the Jaguar I-PACE on the right, posed in the game's photo mode on the Golden Gate Bridge](docs/waymos.jpg)

The game assigns 18 Jaguar I-PACEs and 19 Ojais to its 185 moving and parked civilian cars. The mix varies by street. The Blender models use [Waymo’s fleet photos](https://waymo.com/media-resources/) for the exterior profiles, wheel designs and sensor placement. The wheelbases follow [Jaguar’s I-PACE dimensions](https://www.jaguar.com/content/dam/jdx/pdfs/wltp-figures/Jaguar-I-PACE-TD-Insert-1X5902450000XXEN01P.pdf#page=4) and [published Ojai dimensions](https://carnewschina.com/2026/09/04/zeekr-robotaxis-hit-american-streets-as-waymo-footprint-reaches-14-cities/). The body contours and sensor housings are visual approximations.

## 98.3 Bay FM

[Bay FM](public/radio/bay-fm.mp3) is on by default in cars. Your first keypress or click enables audio. Each session joins the broadcast at a random moment. The station keeps moving while you walk, ride transit, visit a venue or turn the sound off. Pausing and photo mode freeze the broadcast.

Press **T** in a car to switch the radio off or on. The game remembers your choice. Press **N** or tap **Next** to skip a segment. You can also change the radio setting under **Esc → Controls**.

The 21-segment broadcast includes [Here Comes Another Bubble by The Richter Scales](https://www.youtube.com/watch?v=I6IQ_FOCE6I) after the Pied Piper IPO report, a pitch contest judged by a Pier 39 sea lion and an Instinct founder interview that refuses to end. The reports, ads and interviews are satire, performed by ElevenLabs stock voices. The station uses strong language.

## Find a place

**M** opens a north-up street map. Zoom in and hover over a building or hold it on touch. Its card gives the surveyed footprint area, the source of the height and available building records. The footprint number is a survey identifier.

Enter a street address, landmark, neighborhood, park, intersection, coordinates or survey number. Try `710 Steiner Street`, `Painted Ladies`, `Grace Cathedral`, `#548` (Salesforce Tower), `Powell & Market` or `37.791, -122.404`. For houses and apartments, use the number and street name. Omit the unit number.

- **View** centers the map on the original site. **3D** opens a movable photo camera and leaves your car or character in place. You can also press **P** with a building card open.
- Drag to look around, scroll to zoom, use **WASD** to move, **Space / Q** to climb or descend, **H** to hide the controls and **P** to return. Search for the Painted Ladies and choose **3D** for the view from Alamo Square.
- **GPS** plots a route from your current position. **Travel** takes you to a nearby drivable street.

![Street map and building details in the Financial District](docs/building-map.jpg)

Drag to pan and scroll or pinch to zoom. Click a street to set a waypoint. **X** clears it. A job takes over navigation while active. Starting a new job or using fast travel ends the previous one.

![City map with routes, travel points and activities](docs/city.jpg)

## Find your house

Open **M**, type an address and choose **3D**. At a supported home, the camera looks across the street. The arrows show each side of the front. **Walk here** starts first-person play on the opposite sidewalk when there is a suitable landing spot and no job in progress. **P** exits the preview and returns you to your original position.

![A house on 48th Avenue rendered in the game](docs/house.jpg)

Choose **Edit house** to change the architecture, floor count, entrance side, garage and colors. These adjustments fit inside the surveyed height and width. Wider buildings can offer photo fitting alone.

1. Select **Fit a photo** and choose a JPG, PNG or WebP showing a single front wall. A clear, nearly straight-on photograph works best.
2. Drag the top handles to the eaves and the bottom handles to the base of the wall. Keep the street and sky outside the selection. Use the arrow keys for small adjustments.
3. Choose **Apply to house**. Match the front shape to a flat wall, one projecting bay or two bays. **Remove photo** restores the previous model. **Reset house** removes all changes for that section.

Address lookup and photo fitting run in your browser. IndexedDB stores the cropped wall texture and settings locally. Changes belong to the browser profile and site that saved them. A separate local file or development port may have separate storage. **Session only** means the browser could not save the changes. A photo represents the selected front only. Cars, trees and shadows in the crop will stay visible.

## Go inside

Open **M → Venues**, select a destination, then press **E** at the door. You can also arrive from the street and use the prompt near the entrance. Inside, walk up to a highlighted activity or a regular and press **E**. Press **E** to finish interacting, or **F** to leave the building. Each venue has its own walkable indoor scene. The street simulation pauses while you're inside.

| Venue | Neighborhood | What to do |
| --- | --- | --- |
| Sundial Diner | Russian Hill | Work the counter and choose a jukebox track |
| Pixel Pier | Fisherman’s Wharf | Play Orbit on the center cabinet |
| Chromatic | Hayes Valley | Inspect all six prints to complete the collection |
| Club Luna | Mission | Play a rhythm game and change the DJ set |
| Bayview Loft | Nob Hill | Look through the telescope and play a record |
| Westside Customs | Sunset | Inspect the showroom car and visit the paint desk |

![Inside Pixel Pier](docs/arcade.jpg)

## Controls

| Key | Action |
| --- | --- |
| W A S D or arrows | Drive or walk. Hold back to brake, then reverse |
| Space | Handbrake or jump |
| Shift | Sprint on foot |
| F | Get in or out of a car, request or end a Waymo ride, disembark or leave a building |
| E | Request a Waymo or change destinations, take a job or taxi fare, board transit, enter a venue or interact |
| C | Cycle chase, wide, close and driver cameras. On foot, switch between follow and first person |
| Drag / Q | Look around / look behind |
| M / X | Map and destinations / clear GPS |
| P on map | Open a 3D view of the selected building |
| R | Return to the road or the last checkpoint |
| G | Garage, paint and performance parts |
| H / T / N / V | Horn / Bay FM radio / next segment / sound |
| B | Cycle clear skies, marine fog and rain |
| P | Enter or leave photo mode outdoors |
| Esc | Pause, choose time and weather, review controls or end a job |

Touch controls cover driving, walking, activities and menus. Drag to look around. Desktop offers the full keyboard controls.

To ride a cable car or a bus, leave your car, walk alongside the transit vehicle and use **E** when the boarding prompt appears. **F** gets you off. Transit follows simulated routes and stops.

In photo mode, the world freezes. Use WASD to fly, Space and Q to climb or descend, Shift for extra speed, drag to aim, and scroll to zoom. **Y** changes time of day and **B** changes weather. Click a subject to focus on it and press **F** to cycle through deep focus, soft focus and portrait blur. The focus point follows that spot in the frame. **H** hides the controls. **Enter** renders a separate JPEG without the interface, up to about six megapixels at the current window aspect ratio. **P** or **Esc** returns to play.

![Driver view on a rainy night](docs/windshield.jpg)

## Jobs and progression

- **Golden Gate Run**, **Twin Peaks Circuit**, **Pier Pressure** and **Sunset Sprint** are timed drives. Follow the checkpoints and use the radar to anticipate turns.
- **Cable Car Courier** and **Mission Vinyl** involve getting out of the car at both ends of the delivery.
- **Pacific Getaway** and **Broadway Breakout** require finishing the route and evading the patrol.
- A yellow taxi unlocks extra fares. Collect 12 mixtapes for cash and a special paint finish. The mini-games keep personal bests.

Cash, purchases, collectibles, mini-game records, art, settings and job times save in browser storage when available. The local file and local web server can have separate saves. The real-scale version imports your earlier purchases, cash and collectibles into a new save slot. Previous race times remain with the original courses. Reloading starts a fresh drive.

## Light and materials

For the most visible reflections, press **P**, **Y** twice and **B** twice from a clear daytime start. Click the car to focus on it. **P** returns to the same street with the new weather and time. **C** three times from the standard chase camera puts you behind the windshield.

![Russian Hill after dark, saved with the in-game camera](docs/neon.jpg)

The renderer captures the surrounding streets in a local reflection map and traces visible reflections across wet pavement. Headlights, lamps and signs illuminate the street. A height map of nearby buildings estimates how much daylight reaches the ground. Window shaders simulate the depth of rooms behind the glass. The six marked venues have modeled, playable interiors.

The [CC0 scans from Poly Haven](https://polyhaven.com/license) include road materials, masonry, bark, leaves and panoramic skies. The skies were photographed in other locations. See [asset credits](public/notices.txt) for individual source links. The game loads its assets locally. Distant objects use simpler models, and reflections may lag or lose detail as the camera moves.

## Geography and scope

![A view of San Francisco from Alamo Square in the game](docs/steiner.jpg)

The [survey manifest](tools/survey.json) counts 1,950 km of road centerlines, 30,957 segments, 138,980 street-tree records, 5,913 pedestrian and cycle paths and 2,303 park and waterfront features. Air photos and laser elevations suggest another 73,228 tree crowns. These are estimates. Some are culled to protect travel lanes.

The building layer includes all 177,023 building IDs from the DataSF snapshot, in 177,117 sections. Another 2,077 OpenStreetMap ways supply 2,096 sections. One ID can represent several separate structures. The [footprint audit](tools/geo/footprint-audit.json) sums the per-ID areas of intersection between the source polygons and the packed game polygons and divides by the summed areas of union. The result is **99.14%**. This comparison covers the original footprints before landmark substitutions. It measures agreement with the survey only.

Blender triangulated 4,280,564 roof faces, including 3,817 openings. The compiler estimated heights for 167,252 sections from sampled laser returns. USGS samples also inform the relief of 113,079 roofs. The renderer fits 1,695 enclosures to raised clusters. The city tower inventory or an individually modeled building takes precedence where available. The [52 additional Blender models](tools/icons.py) include the Painted Ladies, Grace Cathedral, the Fairmont and distinctive towers and podiums across the Financial District and SoMa. Local architecture stays visible at street level and distant blocks share the same outlines with simpler shading.

![Financial District in photo mode](docs/skyline.jpg)

**Limits of the reconstruction.** The municipal outlines date back to 2010. Demolitions, changes to existing lots and new buildings can be missing or out of date. Aerial imagery can show displaced rooftops on tall structures. Parcel records may cover several buildings. The game infers most street-facing paint, glass, trim, windows, storefronts and roof equipment. The streets do not have complete photographic façade coverage. Business signs, people, transit service, jobs and the six playable interiors are fictional. Other buildings are exterior scenery.

The game uses a local projection in meters. Lane counts, widths, signals, ramps, bridge approaches and some elevations are estimates. The bridges reach the Marin approach and Yerba Buena Island. The rest of the region is backdrop. Expect occasional clipping or traffic conflicts near complex intersections. Use a dedicated map for real travel.

### Data sources

The [SF address index](tools/geo/address-stats.json) contains 224,282 public base addresses. Of these, 220,976 match a building section, sometimes by parcel or proximity. The remaining 3,306 are searchable point locations. Several addresses can belong to a single building. The game fits six Blender house styles to 122,856 sections and supports local photo placement on 15,678 additional sections. The [curb survey](tools/geo/frontage-stats.json) matched 105,714 sections to driveway openings. A garage and its side are inferred for 86,930 fitted homes. [Garden estimates](tools/geo/garden-stats.json) use near-infrared imagery and lidar to position low planting. Plant species, architectural details and most color choices are illustrative.

The City and County of San Francisco publishes the [street centerlines](https://data.sf.gov/d/3psu-pn9h), [building footprints and heights](https://data.sf.gov/d/ynuv-fyni), [street tree inventory](https://data.sf.gov/d/tkzw-k3nq), [analysis neighborhoods](https://data.sf.gov/d/j2bu-swwd) and [park boundaries](https://data.sf.gov/d/3nje-yn2u) used here. Neighborhood labels also include hand-authored local areas. Elevation comes from [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), resampled on an 8 m grid near the city and 64 m outside it. Sampling intervals do not imply survey accuracy.

The [building attributes](tools/geo/assessor.md) combine public planning, assessor, permit and historic survey data. The roof survey samples the [USGS 3D Elevation Program](https://registry.opendata.aws/usgs-lidar/). The map, terrain, tree and roof layers use [2022 USDA NAIP aerial photographs distributed by NOAA](https://www.fisheries.noaa.gov/inport/item/70527). See the [source tile manifest](tools/geo/aerial-stats.json) and [building pipeline](tools/geo/README.md).

Supplemental buildings, building attributes, paths, courts, water and pier features are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via [Geofabrik Northern California](https://download.geofabrik.de/north-america/us/california/norcal.html). The derived databases ship under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) in [blocks.bin](public/city/blocks.bin), [building-names.bin](public/city/building-names.bin), [penthouses.bin](public/city/penthouses.bin), [walks.bin](public/city/walks.bin) and [shores.bin](public/city/shores.bin). The offline version embeds these same gzip streams as base64 in the corresponding tile elements. Coordinates are X = (longitude + 122.44) × 88110 and Z = (37.765 − latitude) × 110990. See the [notices](public/notices.txt) for credits.

## Development

Use a current Node.js release, npm, and a WebGL 2 browser. Models and compiled city streams are included. Running the game requires no map service, API key or Blender installation.

| Command | Result |
| --- | --- |
| `npm run dev` | Local development server |
| `npm run build` | Static site in dist |
| `npm run north-beach` | Standalone North Beach edition in Bayline-North-Beach.html |
| `npm run dogpatch` | Standalone Dogpatch edition in Bayline-Dogpatch.html |
| `npm run chinatown` | Standalone Chinatown edition in Bayline-Chinatown.html |
| `npm run offline` | Rebuild and package the standalone HTML |
| `npm run streets` | Create Bayline-Streets.html with all map data and no radio recording |
| `npm run test:houses` | Check address lookup, street view, editing, photo fitting, persistence and walking in Chrome |
| `node tools/check-homes.mjs` | Verify Bayline-Streets.html with the network disabled and capture screenshots under /tmp/bay-streets |
| `node tools/check-waymos.mjs` | Check fleet mix, book both Waymos, change stops and speed, verify drop-offs, and capture views in /tmp/bay-waymos |
| `npm test` | Check survey coverage, roof triangulation, landmarks, bridges, routes, collisions, venues and search |
| `npm run test:browser` | Playwright with installed Chrome. Tests controls, Bay FM playback, progress, venue entry, job checkpoints, traffic and four continuous time trials |
| `node tools/tour.mjs` | Test 3D building previews, transit, first person, search, aerial photography and GPS |
| `node tools/previews.mjs` | Capture the game and save a focused photo with networking disabled |
| `node tools/skyline.mjs skyline steiner` | Capture the live city with repeatable camera positions in /tmp/bay-images |
| `node tools/profile.mjs --trace` | Measure idle and driving frame times and report the largest draw batches on the dev server at localhost port 5183 |
| `node tools/benchmark.mjs` | Measure uncapped Chrome rendering on Russian Hill, in North Beach and in Chinatown. Reports average FPS, best one-second FPS, 95th percentile frame time and draw counts at 1440 × 850 with a device pixel ratio of 2. Set `DPR=1` for a standard-density display. |
| `node tools/survey.js` | Recount the map and update the survey manifest |

Run the offline build before the browser suite. The suite checks the standalone file when current. It simulates each mission’s checkpoints with traffic active. The continuous time trials use the normal physics and static collision system with moving traffic disabled for repeatability.

### Regenerate the assets

The radio mixer expects the audio from The Richter Scales’ v1.1 recording in `.radio-takes/bubble.webm`. This track is separate from the ElevenLabs recordings.

The finished radio mix and timings ship with the game. [The radio production script](tools/radio.py) contains the scripts, voice assignments, music prompts and running order. To remix cached recordings, use Python with NumPy and FFmpeg on your path. Run `python tools/radio.py .radio-takes` and then `npm run offline`. The raw takes are local and excluded from Git.

To generate missing or edited recordings, install the Python packages `elevenlabs` and `python-dotenv`, set `ELEVENLABS_API_KEY` in the environment or local `.env`, and add `--generate` to the Python command. This spends ElevenLabs credits for each missing take, including the full show if the cache is empty. Check the timing of the two sea lion barks and the interview cutoff after recording new takes.

Blender 5.3 generated the GLBs and triangulated the city and shoreline polygons. The following examples use the macOS Blender path. Substitute the Blender executable on other platforms. Run from the repository root. Rebuilding the scanned assets needs network access, Python 3, curl and FFmpeg. The foliage script downloads and checks its texture inputs automatically.

```sh
python3 tools/materials.py
node tools/skies.mjs
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
for asset in landscape architecture facade icons landmarks vehicles waymo people interiors foliage cockpit housefronts thresholds planting
do
  "$BLENDER" -b -P "tools/$asset.py"
done
```

To refresh the GIS inputs, choose an empty cache directory with at least 12 GB free. The Northern California source download alone is several hundred megabytes. The downloads change over time. Review the manifest and rerun tests after regenerating.

```sh
export BAYLINE_DATA=/tmp/bayline-sources
python3 -m venv /tmp/bayline-geo
PYTHON=/tmp/bayline-geo/bin/python
"$PYTHON" -m pip install -r tools/geo/requirements.txt
"$PYTHON" tools/geo/fetch.py --with-osm
"$PYTHON" tools/geo/survey.py
"$PYTHON" tools/geo/osm_buildings.py
"$PYTHON" tools/geo/buildings.py
"$PYTHON" tools/geo/assessor.py
"$PYTHON" tools/geo/lidar.py
"$PYTHON" tools/geo/rooftops.py
"$PYTHON" tools/geo/rooftop_units.py
"$BLENDER" -b --factory-startup --python-exit-code 1 -P tools/geo/districts.py
"$PYTHON" tools/geo/aerial.py
"$PYTHON" tools/geo/canopy.py
"$PYTHON" tools/geo/addresses.py
"$PYTHON" tools/geo/frontages.py
"$PYTHON" tools/geo/gardens.py
"$PYTHON" tools/geo/audit.py
"$PYTHON" tools/geo/water.py
"$BLENDER" -b -P tools/geo/shoreline.py
"$PYTHON" tools/geo/paths.py
node tools/survey.js
npm run offline
npm test
npm run test:browser
```
