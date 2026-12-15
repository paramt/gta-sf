# Footprint attributes

Run `python tools/geo/assessor.py` with the geo requirements after `fetch.py`. It reads `b00.json` through `b17.json` from `BAYLINE_DATA` (default `/tmp/baysf`), caching selected public fields under `assessor/` there. The script writes only the attribute stream and [aggregate report](assessor-stats.json). Neither includes addresses, parcel numbers, owners, values or permit descriptions.

## Binary contract

Gunzip `public/city/assessor.bin`. Row zero is empty. Each of the 177,023 [DataSF footprints](https://data.sf.gov/d/ynuv-fyni) has eight bytes at eight times its numeric ID suffix, independent of geometry order. For example, `201006.0000687` starts at byte 5,496. Zero means unavailable for a physical field.

| Byte | Interpretation |
| --- | --- |
| 0–1 | Reported year, little-endian unsigned integer |
| 2 | Stories, rounded to the nearest whole floor |
| 3 | 1 house, 2 multifamily or group housing, 3 mixed-use housing, 4 retail, 5 office, 6 industrial, 7 lodging, 8 civic or institutional, 9 medical, 10 parking, 11 other commercial or mixed, 12 open space |
| 4 | 1 wood frame, 2 masonry, 3 reinforced concrete, 4 structural steel, 5 lightweight metal |
| 5 | 1 Victorian, 2 classical or Edwardian, 3 period revival, 4 Deco or Moderne, 5 modern, 6 Craftsman or shingle, 7 industrial, 8 Chinatown district. Tower finishes use 16 glass or metal, 17 concrete, 18 concrete and glass, 19 stone, 20 terra cotta, 21 brick |
| 6 | Flags summed from 1 historic parcel, 2 Article 10/11 or district, 4 district-derived style, 8 tower inventory, 16 probable outbuilding |
| 7 | Percentage of footprint covered by the best Planning polygon, rounded. This measures overlap only |

## Sources and limits

- The [Planning land-use layer](https://data.sf.gov/d/c5ge-t6pj) supplies parcels and uses. The compiler takes the greatest intersection covering at least half the footprint, falling back to the footprint’s SF parcel key. Mixed housing includes commercial floor space. A single nonresidential category needs 80% of commercial area to dominate.
- The [2025 and 2010 assessor rolls](https://data.sf.gov/d/wv5m-vpq2) supply years, stories and structure. The older roll helps match retired lots and redevelopment to the 2010 survey. A year may blend improvements. Garages may be excluded from story counts. [Construction classes](https://www.boe.ca.gov/proptaxes/pdf/ah53124.pdf#page=13) describe structural systems. Finish can differ. [Completed permit](https://data.sf.gov/d/i98e-djp9) observations filed before 2026 supplement missing or inconsistent counts when at least two agree, reach 70% consensus and fit the measured height. Missing timber classifications require 90% agreement.
- [Historic status](https://data.sf.gov/d/3tsw-4idn) covers whole parcels. Styles come from [landmark records](https://data.sf.gov/d/rzic-39gi) and Planning surveys of [South Mission](https://sfplanninggis.org/arcgiswa/rest/services/Preservation/SMission/MapServer/2), [Inner Mission North](https://sfplanninggis.org/arcgiswa/rest/services/Preservation/IMN/MapServer/2) and [Showplace Square](https://sfplanninggis.org/arcgiswa/rest/services/Preservation/Showplace/MapServer/2). A compatible [district theme](https://data.sf.gov/d/m22e-6hkz) and building year can suggest a style when no individual match exists. These inferences carry flag 4.
- The [Tall Building Inventory](https://data.sf.gov/d/5kya-mfst) supplies reported heights in feet, converted to meters in `heightsById`, plus facade and structural data. Matching requires intersection over union of 0.25 with height checks or 0.60 independently. This can include a podium around a tower. The [unbuilt Oceanwide projects](https://www.sfchronicle.com/realestate/article/sf-downtown-oceanwide-tower-21029168.php) are excluded.
- Site histories correct generic parcel records for [Oracle Park](https://www.mlb.com/giants/ballpark/history), [Coit Tower](https://sfrecpark.org/DocumentCenter/View/7387/CoitTowerBrochure_V5), [Sutro Tower](https://www.sutrotower.com/faq) and the [Palace of Fine Arts](https://sfrecpark.org/facilities/facility/details/Palace-of-Fine-Arts-423). The Palace uses the original 1915 design date, before reconstruction.

The source vintages differ. Parcel-level information can describe several structures, and tiny secondary buildings deliberately lose the main building’s attributes. Coverage by field and the SHA-256 of the decompressed stream are in the report.
