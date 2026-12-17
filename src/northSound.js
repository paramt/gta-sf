import { mixer, streetMix } from './northMix.js'
import { soundIds } from './northRecords.js'

// Fetch only audible songs when served over HTTP. The offline packer
// embeds the same MP3s as data separate from the executable JavaScript.
const audio = import.meta.glob('./sounds/*.mp3', { eager: true, import: 'default', query: '?url' })
export async function decodeSet(context, index) {
  const id = soundIds[index]
  const embedded = document.getElementById('sound-' + id)
  const response = await fetch(embedded ? embedded.textContent : audio['./sounds/' + id + '.mp3'])
  if (!response.ok) throw Error('Cannot load ' + id + ' (' + response.status + ')')
  return context.decodeAudioData(await response.arrayBuffer())
}

export function nightSound(context, output) {
  const buffers = []
  const lastHeard = [],
    pending = new Set(),
    retryAt = []
  const bus = mixer(context, output, buffers)
  // Preserve the native sample rate in memory even on 96 kHz devices.
  // AudioBufferSourceNode resamples at playback time.
  const decoder = window.OfflineAudioContext ? new OfflineAudioContext(1, 1, 32000) : context
  let next = 0
  function update(g, t) {
    const silent = g.pause || g.photo || g.profile.mute || document.hidden || g.inside
    if (!silent && t < next) return
    next = t + 0.03
    const channels = silent ? [] : streetMix(g)
    for (const { track } of channels) {
      lastHeard[track] = t
      if (buffers[track] || pending.has(track) || t < retryAt[track]) continue
      pending.add(track)
      decodeSet(decoder, track)
        .then((buffer) => {
          buffers[track] = buffer
        })
        .catch((e) => {
          retryAt[track] = context.currentTime + 15
          console.warn('Unable to decode street sound', track, e)
        })
        .finally(() => pending.delete(track))
    }
    bus.place(channels, t, g.t)
    // A complete song takes tens of MB decoded. Keep the buffers around
    // a corner, but release them once the listener leaves the block.
    for (let i = 0; i < buffers.length; i++) if (buffers[i] && t - lastHeard[i] > 8) buffers[i] = null
  }
  return { update, buffers, voices: bus.voices, bass: bus.bass }
}
