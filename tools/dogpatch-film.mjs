// The lens moves between two points in the live district. The rail and
// street traffic continue advancing on the same clock as the camera.
import { dpWalk } from '../src/dpWalk.js'
const stops = Object.fromEntries([...dpWalk.values()].map((stop) => [stop.key, stop]))
function view(name, length, from, hour = 0, wet = false, to = stops[name].pose) {
  const [x, z, yaw, street] = stops[name].car
  return { name, length, origin: [x, z, yaw], street, from, to, hour, wet }
}
export const shots = [
  view('cove', 94, [4652, 6.44, 305, 4664, 12, 221, 52]),
  view('iron', 74, [4767, 6.35, 478, 4789, 11.97, 496, 58]),
  view('rh', 75, [4623.9, 11.02, 496, 4637, 16.5, 476, 52]),
  { ...view('train', 130, [4587.2, 10.54, 1065, 4577, 10, 1001, 44]), origin: [4591, 1119, 0.075] },
  view('sea', 74, [4536, 14.2, 505, 4553, 15.58, 483, 47]),
  { name: 'drive', length: 98, drive: true, origin: [4577, 781, 1.646], street: '22nd St', speed: 8.5 },
  view('piccino', 76, [4385, 14.11, 799, 4403, 15.9, 807, 54]),
  view('cottages', 71, [4468, 18.23, 659, 4445, 20.8, 648, 52]),
  view('project', 78, [4407.6, 6.85, 1198, 4431, 8.84, 1194, 54]),
  view('saloon', 88, [4553.6, 14.8, 784, 4536, 16.5, 775, 52], 1),
  view('bake', 81, [4536, 15.36, 630, 4556, 16.5, 605, 51], 2, true, [4539, 15.2, 625, 4555, 16.5, 605, 51]),
]
