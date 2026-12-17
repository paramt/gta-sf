// The photo lens may sit above a lane. The walk starts on the pavement,
// facing the venue, with the player's car parked outside the shot.
// Columns follow ctWalk, adding a survey ID for the map highlight.
const route = [
  [
    'The Stinking Rose',
    'Sidewalk stage',
    [2803.3, 30.38, -3770.16, 2805.64, 29.75, -3774.96, 50],
    [2801.27, -3777.56, -2.28, -0.046],
    [2807.56, -3760.44, 0.85, 'Columbus Ave'],
    34858,
  ],
  [
    'Hôtel Bohème',
    'Columbus lodging',
    [2781.8, 30.54, -3786.1, 2790.18, 30.72, -3790.12, 54],
    [2785.86, -3791.37, 0.46, 0.07],
    [2784.59, -3780.48, 0.85, 'Columbus Ave'],
    17254,
  ],
  [
    'Club Fugazi',
    'Green Street',
    [2616.8, 31.64, -3811.5, 2621.85, 31.4, -3823.92, 53],
    [2614.7, -3817.92, -0.87, 0.13],
    [2634.36, -3814.2, 1.71, 'Green St'],
    6787,
  ],
  [
    'Broadway Marquee',
    'Velvet ropes',
    [2980.42, 24.11, -3653.96, 2957.67, 28.62, -3664.78, 51],
    [2966.95, -3643.06, 0.341, 0.086],
    [2984.5, -3655.4, 1.72, 'Broadway'],
    12648,
  ],
  [
    'Tosca Cafe',
    'Café set',
    [2988.7, 21.45, -3607.9, 2996, 20.15, -3611.35, 57],
    [2989.63, -3613.41, -1.884, -0.035],
    [2980.17, -3609.89, -2.29, 'Columbus Ave'],
    3640,
  ],
  [
    'The Saloon',
    'Grant Avenue',
    [2891.2, 30.38, -3722.7, 2898.75, 29.52, -3724.96, 52],
    [2887.7, -3724.15, -1.575, 0.016],
    [2894.22, -3718.82, -2.99, 'Grant Ave'],
    100839,
  ],
  [
    'North Beach',
    'Columbus Avenue',
    [2848, 29.2, -3725, 2939, 26, -3641, 47],
    [2929.88, -3667.14, -1.92, 0.045],
    [2918.85, -3663.33, -2.29, 'Columbus Ave'],
  ],
]

export const northWalk = new Map(
  route.map(([name, caption, pose, foot, car], i) => [name, { name, caption, pose, foot, car, i }]),
)
// Pin the venues themselves. The neighborhood already has a travel spot.
export const northPlaces = route
  .filter((row) => row[5])
  .map(([name, , pose, , , id]) => ({ name, x: pose[3], z: pose[5], ids: [id] }))

// These views preserve the full height of the illustrated Broadway blades
// and frame the second wall of several corners. Shared by search and the tour.
export const shopViews = new Map([
  ['3161/9/0', [2923.67, 24.08, -3649.85, 2950.5, 27.91, -3662.12, 38]],
  ['12648/9/0', [2980.42, 24.11, -3653.96, 2957.67, 28.62, -3664.78, 51]],
  ['44604/-171/0', [2998.55, 23.55, -3660.46, 2992, 25.76, -3646, 50]],
  ['8142/-171/0', [3189.02, 26.49, -3689.81, 3203.44, 25.82, -3680.35, 45]],
  ['3640/99/1', [3046.38, 21.52, -3607.91, 3034.24, 22.46, -3620.25, 51]],
  [63, [2914.25, 26.03, -3668.2, 2918.32, 26.97, -3679.2, 51]],
  [23, [2835.3, 29.84, -3733.6, 2832.1, 29.33, -3725.19, 46]],
  [53, [2774.95, 30.49, -3786.19, 2782.11, 31.03, -3795.22, 47]],
  [78, [2711.93, 31.47, -4038, 2715.4, 31.55, -4050, 46]],
  [158, [2892.65, 30.78, -3746.84, 2882.21, 30.31, -3738.38, 50]],
  [34, [2941.42, 23.05, -3634.09, 2948.14, 22.09, -3622.4, 41]],
])
