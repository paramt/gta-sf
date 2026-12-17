// The lens can stand in the roadway. Place the player on the sidewalk
// instead, with a view toward the same subject and a nearby street for the car.
import { dogpatchStart } from './dpPlan.js'

const west = (x, z) => [x, z, 1.646, '22nd St']
const east = (x, z) => [x, z, -1.496, '20th St']
const north = (x, z) => [x, z, 0.075, '3rd St']
const route = [
  [
    'saloon',
    'Dogpatch Saloon',
    '2496 Third • 22nd Street',
    [4551, 14.56, 784, 4537, 16.33, 775, 52],
    [4538.9, 792.2],
    west(4518, 786),
  ],
  [
    'shops',
    'Giuliana’s Just for You',
    '732 22nd • Reno’s',
    [4499, 13.7, 792, 4505.2, 17.99, 777, 54],
    [4507, 794.6],
    west(4490, 789),
  ],
  [
    'church',
    'Saint Stephen Baptist Church',
    'Tennessee & 22nd',
    [4472, 13.61, 792, 4453, 18.75, 777, 58],
    [4463.1, 797.8],
    west(4453, 791),
  ],
  [
    'row',
    '22nd Street Victorians',
    '800 block • 22nd Street',
    [4438, 13.71, 798, 4422, 17.93, 782, 57],
    [4430, 800.5],
    west(4411, 795),
  ],
  [
    'piccino',
    'Piccino',
    '1001 Minnesota • 22nd Street',
    [4386, 13.95, 796, 4403, 15.9, 807, 54],
    [4380, 804.7],
    [4388, 821, 3.217, 'Minnesota St'],
  ],
  [
    'school',
    'Irving M. Scott School',
    '1060 Tennessee',
    [4472, 16.84, 736, 4443, 20.32, 708, 54],
    [4474.4, 728],
    [4467, 743, 0.075, 'Tennessee St'],
  ],
  [
    'cottages',
    'Pelton Cottages',
    'Tennessee • 20th to 22nd',
    [4468, 18.1, 663, 4445, 20.8, 650, 52],
    [4470.1, 656],
    [4461, 642, 0.075, 'Tennessee St'],
  ],
  [
    'esprit',
    'Esprit Park',
    'Minnesota • North & South Meadows',
    [4338, 16.6, 444, 4302, 16.3, 447, 55],
    [4335, 444],
    [4360, 442, Math.PI, 'Minnesota St'],
  ],
  [
    'moshi',
    'Moshi Moshi',
    '2092 Third • 18th Street',
    [4512, 9.06, 215, 4492, 11.43, 197, 52],
    [4500, 225],
    [4481, 219, 1.646, '18th St'],
  ],
  [
    'cove',
    'Crane Cove Park',
    'Slip 4 • Illinois Street',
    [4654, 6.2, 301, 4668, 12, 225, 52],
    [4654, 296],
    [4606, 298, 0.075, 'Illinois St'],
  ],
  [
    'station',
    'Third and 20th Station',
    'T Third • Northbound',
    [4541, 13.83, 479, 4528, 14.19, 452, 47],
    [4542.6, 474],
    north(4535, 464),
  ],
  [
    'sea',
    'The Sea Star',
    '2289 Third • Wooly Pig & Third Rail',
    [4533, 14.6, 503, 4555, 15.531, 483, 49],
    [4547, 506.9],
    east(4564, 498),
  ],
  [
    'rh',
    'RH San Francisco',
    'Pier 70 • Building 101',
    [4621, 11.23, 494, 4637, 16.41, 476, 53],
    [4629.2, 501.1],
    east(4651, 492),
  ],
  [
    'office',
    'Union Iron Works Office',
    'Pier 70 • 20th Street',
    [4714, 7.58, 494, 4748, 10.08, 473, 54],
    [4718, 494.5],
    east(4734, 485),
  ],
  [
    'iron',
    'Union Iron Works Machine Shop',
    'Pier 70 • Machine halls',
    [4770, 6.1, 477, 4791, 11.97, 496, 57],
    [4778, 474.1],
    east(4755, 484),
  ],
  [
    'loft',
    'Pier 70 Building 12',
    'Mold loft • Maryland Street',
    [4959, 6.1, 674, 4946, 12.8, 697, 49],
    [4957, 681],
    [4964, 649, 3.217, 'Maryland St'],
  ],
  [
    'bake',
    'Neighbor Bakehouse',
    '2343 Third • Long Bridge Pizza',
    [4535, 15.65, 619, 4558, 17.7, 603, 53],
    [4552.4, 607],
    north(4545, 628),
  ],
  [
    'factory',
    'American Industrial Center',
    'Third & 22nd • North building',
    [4551, 14.8, 785, 4574, 18.55, 769, 59],
    [4567.4, 790.04],
    north(4558, 751),
  ],
  [
    'third',
    'Dogpatch',
    'Third & 22nd • South building',
    [4554, 14.9, 782, 4575, 19, 815, 54],
    [4565.9, 774.3],
    dogpatchStart,
  ],
  [
    'museum',
    'Museum of Craft and Design',
    '2569 Third Street',
    [4560, 12.3, 896, 4582, 15.5, 882, 55],
    [4578.68, 898],
    north(4576, 871),
  ],
  [
    'train',
    'Third and 23rd Station',
    'T Third • 23rd Street',
    [4585, 10.3, 1059, 4577, 10, 1001, 45],
    [4592.5, 1053],
    north(4586, 1040),
  ],
  [
    'project',
    'Minnesota Street Project',
    '1275 Minnesota • Besharam',
    [4409, 6.75, 1195, 4431, 8.84, 1194, 54],
    [4407, 1194.7],
    [4414, 1179, 0.075, 'Minnesota St'],
  ],
]
export const dpWalk = new Map(
  route.map(([key, name, caption, pose, [x, z], car], i) => {
    const yaw = Math.atan2(x - pose[3], z - pose[5])
    const tilt = Math.atan2(pose[4] - pose[1], Math.hypot(pose[3] - pose[0], pose[5] - pose[2]))
    return [name, { name, key, caption, pose, foot: [x, z, yaw, tilt], car, i }]
  }),
)

// Secondary entrances share the same building model. Orient the inspector
// toward their own door, even when the survey covers an entire factory.
// Sign centers in world metres, followed by the outward wall direction.
// Keep the camera clear of the shop's own awning and the opposite curb.
const shops = [
  ['Reno’s', 4509.4, 777.7, 'S'],
  ['Dogpatch Games', 4481.2, 770.5, 'W'],
  ['Marcella’s Lasagneria', 4480.6, 776.3, 'W'],
  ['Honeybear Boba', 4454.6, 800.3, 'N'],
  ['Hugomento', 4513.3, 794.5, 'N'],
  ['CoffeeShop', 4369.9, 789.4, 'S'],
  ['Rickshaw Bagworks', 4354.2, 789, 'S'],
  ['Piccino Coffee Bar', 4411.5, 802, 'N'],
  ['Jim’s Smoke Shop & Deli', 4599.3, 485.5, 'S'],
  ['Wooly Pig', 4550.6, 491, 'S'],
  ['Third Rail', 4556.1, 489.7, 'S'],
  ['Bandit', 4564.6, 489.1, 'S'],
  ['Happy Cow', 4543.9, 480.4, 'W'],
  ['Jolt ’n Bolt', 4557.6, 557.1, 'W'],
  ['Domaine', 4558.1, 564.7, 'W'],
  ['Letterform Archive', 4555.7, 575.2, 'W'],
  ['Blendsville', 4559.6, 583.3, 'W'],
  ['Long Bridge Pizza Company', 4554.1, 613.8, 'W'],
  ['Velocipède Cyclery', 4556.1, 637.5, 'W'],
  ['Revel', 4557.5, 655.3, 'W'],
  ['La Fromagerie', 4558, 673.3, 'W'],
  ['Zus', 4559.6, 686.2, 'W'],
  ['Body Manipulations', 4562.3, 717.8, 'W'],
  ['Olivier’s Butchery', 4626.7, 731.7, 'E'],
  ['Triple Aught Design', 4578.6, 771.4, 'S'],
  ['Together Lounge', 4537.2, 753.9, 'E'],
  ['Humphry Slocombe', 4567.9, 793.4, 'W'],
  ['Souvla', 4570.2, 809.6, 'W'],
  ['Mainstay Markets', 4594, 790.1, 'N'],
  ['Shipyard K9 Supplies', 4585.9, 790.7, 'N'],
  ['The Cheese School of San Francisco', 4574.5, 843.9, 'W'],
  ['Dogpatch Boulders', 4584.1, 928.9, 'W'],
  ['Besharam', 4428.4, 1203.6, 'W'],
  ['Standard Deviant Brewing', 4949, 704.7, 'E'],
  ['Dogpatch YMCA', 4635.9, 214.5, 'N'],
]
export const dpShops = new Map(
  shops.map(([name, x, z, side]) => {
    const yaw = 0.075 + ('SENW'.indexOf(side) * Math.PI) / 2
    return [name, { name, x, z, dx: Math.sin(yaw), dz: Math.cos(yaw) }]
  }),
)
export const dpPlaces = [
  { name: 'The Stack at Power Station', x: 5122.6, z: 997.1 },
  ...[...dpWalk.values()]
    .filter(({ name }) => name !== 'Dogpatch' && name !== 'Esprit Park')
    .map(({ name, pose }) => ({ name, x: pose[3], z: pose[5] })),
  ...dpShops.values(),
]
