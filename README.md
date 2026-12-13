# Bayline • San Francisco

A single-player, third-person driving game in a condensed, fictional version of San Francisco. Start at the top of Russian Hill in a Comet GT. Take the road down to the water, turn left along the waterfront and head north through the Presidio to reach the Golden Gate Bridge.

![Russian Hill in Bayline](docs/russian-hill.jpg)

## Play

Open **Bayline.html** directly in a WebGL 2 browser, or serve the project with Vite. The standalone build contains its own models, code, fonts and audio engine. It can be moved to another computer as one file.

| Control | Action |
| --- | --- |
| W A S D or arrow keys | Drive or walk. Hold back to brake and then reverse. |
| Space | Handbrake or jump |
| F | Exit when slow, or enter the closest vehicle |
| Shift | Sprint |
| E | Start a nearby job or accept a taxi fare |
| M | Map, jobs and fast travel |
| G | Preview paint and upgrade the Comet GT |
| Drag | Rotate camera |
| C / Q | Change camera distance / hold to look back |
| R | Recover on the road or at the previous checkpoint |
| H / T / V | Horn / Bay FM radio / mute |
| Esc | Pause, change time of day or view all controls |

Touch devices have steering, throttle, braking and action buttons. Drag the game view to look around. Tap the mission prompt to start.

## Explore

- **Golden Gate Run** starts on Russian Hill. Follow the gold checkpoints through the Presidio and over the bridge into Marin. Brake before the first left at the water.
- **Cable Car Courier** requires you to leave the car for pickup and delivery. Follow the tracks south and drive across town.
- **Pacific Getaway** sends you west to Ocean Beach. Stay out of the patrol's reach long enough to clear your stars.
- **Twin Peaks Circuit** climbs the hills and loops back through Golden Gate Park.
- Enter a yellow cab to take extra fares. Pink notes on the map mark 12 collectible mixtapes. Each pays $200. The full set unlocks a special paint finish.

Select a job in the map to travel to its start and launch it immediately. Click a street to set a personal GPS waypoint. X clears the waypoint. Traveling to a different location ends the active job. The map, garage and controls menus pause the clock.

Cash, purchases, mixtapes, settings and best times save in browser storage. Local files and local server addresses can have separate saves. Refreshing restarts the drive. The city uses simplified traffic, building exteriors and compressed geography. Alcatraz is a background landmark.

## Development

Install dependencies with `npm ci` and start the development server with `npm run dev`. Use the URL printed by Vite.

| Command | Result |
| --- | --- |
| `npm run build` | Production website in `dist/` |
| `npm run offline` | Rebuilds the website and packages `Bayline.html` |
| `npm test` | Checks the terrain, coastal pavement, navigation and movement |
| `npm run test:browser` | Launches headless Chrome, exercises controls and saves, simulates job progression and drives the first race using steering, acceleration and braking |

The browser suite uses Playwright with installed Chrome. It also loads the standalone build with network access disabled if the file exists.

## Blender assets

The models in `public/models/` are generated with Blender Python. The included GLBs are ready for play. To regenerate them from the project root with Blender 5.3 on macOS, run

```sh
node tools/survey.js
for asset in landscape architecture landmarks vehicles
do
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P "tools/$asset.py"
done
npm run offline
```

The shared survey keeps the physics heights, street geometry and coast aligned. Three.js handles instancing, shadows, animation, sky, water and effects. Audio is synthesized in the browser. See [third-party notices](public/notices.txt) for library and font licenses.
