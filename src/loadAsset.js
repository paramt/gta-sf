// The city starts dozens of downloads at once. Limit the burst against a
// cold CDN cache and retry temporary failures, including opaque image errors.
const waiting = []
let available = 8

export async function loadAsset(path, load) {
  const url = import.meta.env.BASE_URL + path
  if (available) available--
  else await new Promise((resolve) => waiting.push(resolve))
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        return await load(url)
      } catch (error) {
        const status = error.response?.status
        if (attempt === 2 || (status && status < 500 && status !== 429)) throw error
        await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt))
      }
    }
  } finally {
    if (waiting.length) waiting.shift()()
    else available++
  }
}
