// OUT=/tmp/dogpatch WIDTH=1280 node tools/dogpatch.mjs saloon rh cove drive
import { shots } from './dogpatch-film.mjs'
import { capture } from './capture.mjs'
import { dogpatchStart } from '../src/dpPlan.js'
import { dpWalk } from '../src/dpWalk.js'
const views = {
  ...Object.fromEntries([...dpWalk.values()].map(({ key, pose }) => [key, pose])),
  day: null,
  drive: null,
  wetdrive: null,
  downhill: null,
  nightdrive: null,
  dusk: [4553, 14.9, 784, 4535, 16.76, 774, 53, 1],
  rain: [4539, 15.2, 629, 4555, 16.5, 605, 51, 2, 2],
}
await capture({
  district: 'Dogpatch',
  file: 'Dogpatch',
  folder: 'dogpatch',
  places: [...dpWalk.keys()],
  start: dogpatchStart,
  reverse: [4538, 691, 3.22, '3rd St'],
  views,
  shots,
})
