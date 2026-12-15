import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { addressFor, loadAddresses, searchAddresses } from '../src/addresses.js'
import { footprints, loadCity, mapFile, roadDist, spots } from '../src/city.js'
import { cityLots } from '../src/districts.js'
import { searchCity } from '../src/search.js'

await loadCity()
await loadAddresses()
const lots = cityLots()
const lookup = (text) => searchCity(text, spots[0], lots)[0]

test('the address index and building survey are a matched pair', async () => {
  const [json, file] = await Promise.all([
    readFile('tools/geo/address-stats.json', 'utf8'),
    mapFile('addresses'),
  ])
  const audit = JSON.parse(json)
  assert.equal(createHash('sha256').update(footprints).digest('hex'), audit.buildingStreamSHA256)
  assert.equal(createHash('sha256').update(new Uint8Array(file)).digest('hex'), audit.addressStreamSHA256)
  assert.equal(lots.all.length, audit.buildingSections)
  assert.ok(lots.all.every((b, i) => b.ordinal === i))
  assert.equal(new DataView(file).getUint32(8, true), audit.rows)
  assert.ok(audit.rows > 220000)
  assert.ok(audit.matchedAddresses > 0.97 * audit.rows)
  assert.equal(audit.matches.pointOnly + audit.matchedAddresses, audit.rows)
})

test('each Painted Lady has its own numbered target, road spawn and outward facing', () => {
  for (let n = 710; n <= 722; n += 2) {
    const { name, target, spot } = lookup(n + ' Steiner Street, San Francisco, CA 94117')
    assert.equal(name, n + ' Steiner St')
    assert.equal(target.special.mesh, 'steiner' + n)
    assert.equal(lots.all[target.ordinal], target)
    assert.ok(roadDist(spot.x, spot.z) < 0)
    const a = addressFor(target)
    assert.equal(a.label, name)
    assert.equal(a.confidence, 'inside')
    assert.equal(a.number, String(n))
    assert.equal(a.roadX, spot.x)
    assert.equal(a.roadZ, spot.z)
    assert.ok(Math.abs(Math.hypot(a.nx, a.nz) - 1) < 1e-7)
    assert.ok((a.roadX - target.x) * a.nx + (a.roadZ - target.z) * a.nz > 0)
    assert.equal(addressFor(target, a.nx, a.nz), a)
    assert.equal(addressFor(target, -a.nx, -a.nz), null)
  }
})

test('numbered streets support ordinal words, abbreviations and optional suffixes', () => {
  for (const query of ['1601 19th', '1601 nineteenth avenue', '1601 19 av.', '1601 019TH AVE']) {
    assert.equal(lookup(query).name, '1601 19th Ave')
  }
  for (const query of ['151 Third Street', '151 03RD ST', '151 3rd St. SF', '151 3 St']) {
    const hit = lookup(query)
    assert.equal(hit.name, '151 3rd St')
    assert.equal(hit.target.name, 'San Francisco Museum of Modern Art')
  }
  assert.ok(searchAddresses('104 3rd', spots[0], lots).every((hit) => hit.label.startsWith('104 3rd ')))
  assert.equal(lookup('710 stein').name, '710 Steiner St')
  assert.equal(lookup('710 Steiner St. Apt 2').name, '710 Steiner St')
})

test('requested facade survives the lookup when a building has several addresses', () => {
  const { name, target } = lookup('1 Dr. Carlton B. Goodlett Place')
  assert.equal(target.name, 'San Francisco City Hall')
  const east = addressFor(target, name)
  const west = addressFor(target, -east.nx, -east.nz)
  assert.equal(west.street, 'Van Ness Ave')
  assert.equal(lookup(west.label).target, target)
  const tower = lookup('415 Mission St')
  assert.equal(tower.target.name, 'Salesforce Tower')
  assert.equal(addressFor(tower.target, tower.name).label, '415 Mission St')
  assert.equal(addressFor(tower.target, 'unknown'), null)
})

test('point-only results retain their coordinates and route to a usable street', () => {
  const { target, spot } = lookup('26 Embarcadero')
  assert.equal(target.confidence, 'pointOnly')
  assert.equal(addressFor(target), null)
  assert.ok(Number.isFinite(target.x) && Number.isFinite(target.z))
  assert.ok(roadDist(spot.x, spot.z) < 0)
})

test('loading house numbers preserves existing search modes', () => {
  assert.equal(lookup('16th & Mission').name, '16th St & Mission St')
  assert.equal(lookup('37.791, -122.404').name, 'Kearny St')
  assert.equal(lookup('Espirit Park').name, 'Esprit Park')
  assert.equal(lookup('#548').target.id, 548)
  assert.ok(searchCity('Painted Ladies', spots[0], lots).some((hit) => hit.target.mesh === 'steiner722'))
})
