# Reconstructing San Francisco

See the main [build sequence](../../README.md#regenerate-the-assets). The shipped map works without a remote terrain service. All coordinates are relative to −122.44°, 37.765°. X increases east by 88,110 meters per degree of longitude and Z increases south by 110,990 meters per degree of latitude. Up is Y in the renderer.

## Reference geometry

1. [DataSF building footprints](https://data.sf.gov/d/ynuv-fyni) provide the primary outlines. One SF16 identifier may own multiple disconnected polygons. The compiler retains separate exterior and interior rings. It simplifies the survey at 13 cm tolerance and quantizes the final horizontal offsets to 10 cm. Very narrow geometry may change or disappear.
2. [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via [Geofabrik](https://download.geofabrik.de/north-america/us/california/norcal.html) supply extra structures and some missing attributes. The extraction uses closed ways in the game area. A match needs overlap exceeding 56% of the larger area. Supplemental ways require less than 18.5% overlap with the municipal source. Areas already covered are subtracted. Filtering and clipping can miss new structures on redeveloped lots. The city snapshot takes precedence on those lots.
3. The [assessor and planning joins](assessor.md) attach year, floors, use, construction and design. A property can have multiple buildings. The game ignores implausible story counts when dividing a wall into floors. OSM paint colors are used where encoded. Otherwise material and era select a palette.
4. [USGS 3DEP](https://registry.opendata.aws/usgs-lidar/) provides the [San Francisco EPT point cloud](https://usgs-lidar-public.s3.us-west-2.amazonaws.com/CA_SanFrancisco_1_B23/ept.json). Levels 0 through 6 supplied 102,969,223 filtered sample points in this build. The compiler bins upper elevations at 2 m and ground at 8 m. It checks coverage, height dispersion and consistency with earlier observations. It takes a central height percentile and local median offsets relative to the roof. Missing or uncertain measurements fall back to a previous height or an estimate. These sample spacings and quantization units describe the file and do not imply physical accuracy.
5. Blender uses constrained Delaunay triangulation on complex roofs, retains holes and checks signed area before writing the game stream. The renderer uses the same footprints for detailed and distant views. The [audit](footprint-audit.json) compares decompressed rings to each raw DataSF ID using planar area before landmark replacement. Its hash covers the complete decompressed stream. It does not measure the accuracy of elevations, interiors, façade colors, dates or OSM additions.
6. [USDA NAIP](https://www.fisheries.noaa.gov/inport/item/70527) imagery from May 2022 is projected into the same grid as the game. The [imagery manifest](aerial-stats.json) includes the twelve input filenames and digests. The renderer retains a 4 m overview and four adjacent 1 m tiles. Tall buildings can lean across the image because of the angle of the aerial camera. Roof texture blending decreases with height to reduce those artifacts.
7. Elevated clusters in the laser surface suggest possible roof structures. Enclosures and louvers model those volumes. Green pixels coinciding with elevated local maxima away from the street-tree inventory and building rings give probable extra tree crowns. The renderer excludes travel lanes. The extraction does not identify plant species or the specific function of rooftop equipment.

Some sites are represented by individually modeled Blender landmarks. See [site definitions](../../src/icons.js), [additional sites](../../src/stock.js) and the [Blender script](../icons.py). A custom model may represent several sections. Bridge supports use the bridge geometry and deck collisions. Neither the number of mesh instances nor the number of footprint sections represents a count of all current physical buildings.

## Addresses and street fronts

Run the street compilers after Blender has written the building stream. Two of the indexes link to its exact section order. Rebuild them together after any change in building geometry. Keep the assessor land pages, four-band NAIP tiles and lidar cache for the spatial joins.

- [addresses.py](addresses.py) links [SF Enterprise Addressing System](https://data.sf.gov/d/3mea-di5p) points to footprints. It first tests the point, then the overlapping parcel and finally a nearby unambiguous wall. The [audit](address-stats.json) records the source and stream hashes and the number of matches by method. Each packed row references a street, number suffix and section ordinal. A missing section uses 0xffffffff. Search routes to the named street when reachable. Unit and occupant details are omitted.
- [frontages.py](frontages.py) casts five rays inland from each eligible [SFMTA Digital Curb](https://data.sf.gov/d/wntw-x37e) driveway line. At least four must agree on the first section. The [20-byte record layout](frontage-stats.json) stores both the measured curb and the projected point on the wall. The game uses the mapped opening for curb slopes and parking clearance. A front garage is inferred only when the driveway faces the fitted street wall.
- [gardens.py](gardens.py) combines near-infrared and red observations with lidar heights, then excludes mapped driveways, entrances and streets. The [patch summary](garden-stats.json) includes the record format, area and acquisition dates. Species and exact boundaries are unknown.

The game fits repeated storeys, entrance assemblies and cornices to the local wall direction, width and eave height. [Housefronts](../housefronts.py), [photo surfaces and thresholds](../thresholds.py) and [garden plants](../planting.py) are Blender assets. Individual edits stay in the player's browser. They are separate from the survey and the offline build.

## Database format

The [building stream](../../public/city/blocks.bin) is gzip-compressed. Its eight-byte header consists of ASCII `BSF3` followed by a little-endian unsigned 32-bit section count. Each section begins with 36 bytes in Python struct format `<ihhHBhHHiBBBHHBBHHH`.

| Offset | Field |
| --- | --- |
| 0 | Signed ID, positive DataSF suffix or negative OSM way ID |
| 4, 6 | Signed X and Z origins, quarter meters |
| 8 | Height above local ground, decimeters |
| 10 | Street frontage eligibility for the gameplay venues |
| 11 | Signed yaw in radians × 10,000 |
| 13, 15 | Street-aligned full width and depth, decimeters |
| 17 | Negative OSM way ID of the matching observation, or zero |
| 21–23 | Storeys, construction and land-use codes |
| 24, 26 | Wall and roof colors, RGB565, zero for unspecified |
| 28 | Low bits indicate estimate (0), DataSF (1), OSM (2) or 3DEP (3). Bit 7 denotes a vertical offset array |
| 29 | Number of holes |
| 30, 32, 34 | Perimeter vertex count, total vertex count and triangle count |

Next come the hole sizes as unsigned 16-bit integers. The exterior size equals the perimeter count less the sum of hole sizes. Each vertex stores signed 16-bit X and Z offsets in decimeters. Order is exterior, holes, then internal roof samples. The optional vertical offsets are signed bytes in decimeters. Three unsigned indices per triangle follow, using one byte when there are at most 256 vertices and two bytes otherwise. The decoder lives in [stock.js](../../src/stock.js).

The [names](../../public/city/building-names.bin) stream is a gzipped JSON object keyed by signed ID. The [roof features](../../public/city/penthouses.bin) stream contains gzipped JSON rows `[id, originX, originZ, features]`. Each feature has relative X and Z, width, depth and rise in decimeters. [Tree crown candidates](../../public/city/groves.bin) are gzipped triples of little-endian signed 16-bit integers giving X and Z in quarter meters and height in decimeters. The standalone file embeds the compressed databases in base64 script elements named `tile-` plus the filename without extension.

See the [attributions and ODbL notice](../../public/notices.txt) for the derived databases.
