import { dogpatchBlocks } from './dpBlocks.js'
import { stream } from './dpKit.js'
import { transitCells, rollingStock } from './dpTransit.js'
import { parkCells } from './dpWaterfront.js'
import { diners } from './northDiners.js'
export function dogpatch(scene, assets, lots) {
  const stock = rollingStock(scene, assets, lots)
  const cells = [...dogpatchBlocks(lots), ...transitCells(lots), ...parkCells(lots)]
  const geometry = stream(scene, cells)
  let people
  return {
    blocks: stock.blocks,
    update(p, time, rebuild) {
      geometry(p, time, rebuild)
      stock.update(p, time, rebuild)
      if (!people && rebuild && cells.some((c) => c.obj?.visible && c.guests?.length))
        people = diners(scene, assets)
      people?.(cells, p, time, rebuild)
    },
  }
}
