// No address or source photograph is sent anywhere. Use the surveyed section
// key because a lot can have several street numbers and roof sections.
const changes = new Map()
const key = (b) => [b.id, b.x, b.z, b.n, b.ordinal].join('/')
let db

export async function loadHomeEdits() {
  try {
    db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('bayline-homes', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('fronts', { keyPath: 'id' })
      req.onsuccess = () => resolve(req.result)
      req.onerror = req.onblocked = () => reject(req.error)
    })
    db.onversionchange = () => {
      db.close()
      db = null
    }
    await new Promise((resolve, reject) => {
      const req = db.transaction('fronts').objectStore('fronts').getAll()
      req.onsuccess = () => {
        for (const record of req.result) changes.set(record.id, record)
        resolve()
      }
      req.onerror = () => reject(req.error)
    })
  } catch {
    // IndexedDB can be disabled in a private tab or a local file.
    db = null
  }
}
export function editsFor(b) {
  return changes.size ? changes.get(key(b)) : undefined
}
export async function setEdits(b, patch) {
  const id = key(b)
  const record = patch && { ...changes.get(id), ...patch, id }
  if (record) changes.set(id, record)
  else changes.delete(id)
  if (!db) return false
  try {
    return await new Promise((resolve) => {
      const tx = db.transaction('fronts', 'readwrite')
      tx.oncomplete = () => resolve(true)
      tx.onabort = () => resolve(false)
      const store = tx.objectStore('fronts')
      if (record) store.put(record)
      else store.delete(id)
    })
  } catch {
    return false
  }
}
