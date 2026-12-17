// Keep the small catalogue available to the menu, animators and offline
// mixer without importing any audio into their Node entry points.
export const license = 'https://creativecommons.org/licenses/by/4.0/'
function macLeod(id, title, bpm, isrc) {
  return {
    id,
    title,
    bpm,
    artist: 'Kevin MacLeod',
    url: 'https://incompetech.com/music/royalty-free/index.html?Search=Search&isrc=' + isrc,
  }
}

export const jazz = [
  macLeod('cool-side', 'On the Cool Side', 120, 'USUAN1100124'),
  macLeod('just-as-soon', 'Just As Soon', 109, 'USUAN1100185'),
  // The players mark the fast bebop number in half time.
  macLeod('osaka', 'Off to Osaka', 239 / 2, 'USUAN1100128'),
]
export const dance = [
  macLeod('cut-and-run', 'Cut and Run', 109, 'USUAN1100851'),
  macLeod('ethernight', 'Ethernight Club', 117, 'USUAN2100002'),
]
export const rap = [
  {
    id: 'i-insist',
    title: 'I Insist (J. Glaze Remix)',
    artist: 'Kellee Maize and J. Glaze Productions',
    url: 'https://freemusicarchive.org/music/Kellee_Maize__J_Glaze_Productions/The_Remixes/I_Insist_J_Glaze_Remix/',
  },
  {
    id: 'in-tune',
    title: 'In Tune – Remix 2',
    artist: 'Kellee Maize',
    url: 'https://freemusicarchive.org/music/Kellee_Maize/The_Remixes/In_Tune_-_Remix_2/',
  },
]
export const records = [...jazz, ...dance, ...rap]
export const soundIds = [...records.map((r) => r.id), 'sidewalk']
export const clubTrack = (index) => jazz.length + (index % dance.length)
export const carTrack = (stereo) => jazz.length + dance.length + stereo - 1
export const crowdTrack = records.length
