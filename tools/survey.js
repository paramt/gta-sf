// Recompute the map manifest from the exact streams the browser consumes.
import { writeFile } from 'node:fs/promises'
import * as map from '../src/city.js'
import { monuments } from '../src/icons.js'
import { knownPlaces } from '../src/stock.js'
import { cityLots } from '../src/districts.js'
import { initRoutes, missions, pathLength } from '../src/routes.js'
await map.loadCity()
const lots = cityLots()
initRoutes()
const paths = map.footpaths.reduce(
  (total, { path }) =>
    total +
    path.reduce((d, p, i) => (i ? d + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : d), 0),
  0,
)
const manifest = {
  reference: 'WGS84, local east and south axes in meters',
  origin: map.coordinates(0, 0),
  streets: new Set(map.roads.map((r) => r.name)).size,
  segments: map.roads.length,
  lengthMeters: Math.round(map.roads.reduce((sum, r) => sum + r.len, 0)),
  nodes: map.nodes.length,
  connected: map.nodes.filter((n) => n.main).length,
  trails: map.footpaths.length,
  trailMeters: Math.round(paths),
  shorelineFeatures: map.waterfront.length,
  trees: map.trees.length / 3,
  neighborhoods: new Set(map.neighborhoods.map((n) => n.name)).size,
  parkPolygons: map.parks.length,
  buildings: lots.all.length,
  probableTreeCrowns: map.crowns.length / 3,
  buildingCoverage: {
    dataSFIds: new Set(lots.all.filter((b) => b.id > 0).map((b) => b.id)).size,
    dataSFParts: lots.all.filter((b) => b.id > 0).length,
    supplementalOSMIds: new Set(lots.all.filter((b) => b.id < 0).map((b) => b.id)).size,
    supplementalOSMParts: lots.all.filter((b) => b.id < 0).length,
    courtyardRings: lots.all.reduce((sum, b) => sum + (b.ends ? b.ends.length - 1 : 0), 0),
    perimeterVertices: lots.all.reduce((sum, b) => sum + b.n, 0),
    roofInteriorVertices: lots.all.reduce((sum, b) => sum + b.nv - b.n, 0),
    roofTriangles: lots.all.reduce((sum, b) => sum + b.nt, 0),
    rooftopUnits: lots.all.reduce((sum, b) => sum + (b.boxes?.length || 0), 0),
    roofsWithRelief: lots.all.filter((b) => b.relief).length,
    compiledHeightSources: Object.fromEntries(
      ['estimated', 'DataSF', 'OpenStreetMap', 'USGS'].map((source, k) => [
        source,
        lots.all.filter((b) => b.surveySource === k).length,
      ]),
    ),
    towerHeightOverrides: lots.all.filter((b) => b.source === 4).length,
    bespokeModelsInIcons: monuments.length,
    indexedNames: knownPlaces.length,
  },
  destinations: map.spots.map(({ x, z, name }) => ({
    name,
    coordinates: map.coordinates(x, z).map((n) => +n.toFixed(6)),
    elevation: +map.heightAt(x, z).toFixed(2),
  })),
  venues: map.venues.map(({ name, x, z }) => ({
    name,
    street: map.nearest(x, z).road.name,
    coordinates: map.coordinates(x, z).map((n) => +n.toFixed(6)),
  })),
  missions: missions.map((m) => ({
    name: m.name,
    meters: Math.round(m.legs.reduce((sum, leg) => sum + pathLength(leg), 0)),
    seconds: m.time,
  })),
}
await writeFile('tools/survey.json', JSON.stringify(manifest, null, 2) + '\n')
