import { describe, expect, it } from 'vitest'
import { Era, WaterworkKind } from '../components/eras.js'
import { KingdomId } from '../components/kingdoms.js'
import {
    PRINTED_CANALS,
    RIVER_COURSES,
    RiverId,
    canalId,
    isRiver,
    neighbours,
    type CanalId,
    type HexId
} from '../components/map.js'
import type { Waterwork } from './gameState.js'
import { wetCanals } from './water.js'

// A river area and a run of land areas leading away from it, clear of other rivers and of the
// board's own canals.
function runFromRiver(length: number): { river: HexId; land: HexId[] } {
    const printed = new Set(PRINTED_CANALS.flatMap((id) => id.split('-')))
    const grow = (path: HexId[]): HexId[] | undefined => {
        if (path.length === length + 1) return path
        for (const next of neighbours(path[path.length - 1])) {
            if (isRiver(next) || printed.has(next) || path.includes(next)) continue
            if (path.slice(0, -1).some((earlier) => neighbours(earlier).includes(next))) continue
            const found = grow([...path, next])
            if (found) return found
        }
        return undefined
    }
    for (const river of RIVER_COURSES[RiverId.One]) {
        const path = grow([river])
        if (path) return { river, land: path.slice(1) }
    }
    throw Error('No run of land beside river one')
}

const { river, land } = runFromRiver(4)
const [a, b, c, d] = land
const run: CanalId[] = [canalId(river, a), canalId(a, b), canalId(b, c), canalId(c, d)]

function waterwork(hexId: HexId, kind: WaterworkKind, era: Era): Waterwork {
    return { hexId, kind, era, kingdomId: KingdomId.Akkad }
}

function wetOf(waterworks: Waterwork[]): CanalId[] {
    const wet = wetCanals({ canals: run, waterworks })
    return run.filter((id) => wet.has(id))
}

describe('canals water can reach', () => {
    it('are dry without a reservoir', () => {
        expect(wetOf([waterwork(a, WaterworkKind.Pump, Era.Two)])).toEqual([])
    })

    it('run one step from a reservoir onto land', () => {
        expect(wetOf([waterwork(river, WaterworkKind.Reservoir, Era.One)])).toEqual([run[0]])
    })

    it('run as far as a fed pump reaches', () => {
        const reservoir = waterwork(river, WaterworkKind.Reservoir, Era.One)
        expect(wetOf([reservoir, waterwork(a, WaterworkKind.Pump, Era.Two)])).toEqual(
            run.slice(0, 3)
        )
    })

    it('stop at another pump, which pumps on with its own reach', () => {
        const reservoir = waterwork(river, WaterworkKind.Reservoir, Era.One)
        const mill = waterwork(a, WaterworkKind.Pump, Era.Millennium)
        expect(wetOf([reservoir, mill, waterwork(b, WaterworkKind.Pump, Era.One)])).toEqual(
            run.slice(0, 3)
        )
    })

    it('include the canals of a mill fed through another pump', () => {
        const reservoir = waterwork(river, WaterworkKind.Reservoir, Era.One)
        const pump = waterwork(a, WaterworkKind.Pump, Era.One)
        expect(wetOf([reservoir, pump, waterwork(b, WaterworkKind.Pump, Era.Millennium)])).toEqual(
            run
        )
    })
})
