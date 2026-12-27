import { STABLES_STEPS, ZONE_STEPS } from '../components/setup.js'
import { BuildingType } from '../components/buildings.js'
import type { Countryside } from './countryside.js'
import type { HydratedEstate } from './estate.js'
import { cityHexes, type HexId } from './hexes.js'
import type { Land } from './land.js'

export type Reach = { steps: number; sails: boolean }

export function reachOf(estate: HydratedEstate): Reach {
    return {
        steps: ZONE_STEPS + (estate.works(BuildingType.Stables) ? STABLES_STEPS : 0),
        sails: estate.works(BuildingType.Harbour)
    }
}

export function settledHexes(countryside: Countryside, playerId: string): HexId[] {
    const mine = (owned: { playerId: string }) => owned.playerId === playerId
    return [
        ...countryside.cities.filter(mine).flatMap((city) => cityHexes(city.center)),
        ...countryside.inns.filter(mine).map((inn) => inn.hex)
    ]
}

function onFoot(land: Land, from: readonly HexId[], steps: number): Set<HexId> {
    const reached = new Set(from)
    let edge = [...from]
    for (let step = 0; step < steps; step++) {
        const next = new Set(
            edge
                .flatMap((hex) => land.adjacent(hex))
                .filter((hex) => !land.isSea(hex) && !reached.has(hex))
        )
        for (const hex of next) reached.add(hex)
        edge = [...next]
    }
    return reached
}

function bySea(land: Land, from: readonly HexId[]): Set<HexId> {
    const water = new Set(
        from.flatMap((hex) => land.adjacent(hex)).filter((hex) => land.isSea(hex))
    )
    const reached = new Set(water)
    for (const hex of water) {
        for (const next of land.adjacent(hex)) {
            reached.add(next)
            if (land.isSea(next)) water.add(next)
        }
    }
    return reached
}

// The zone of control: rulebook figure 2. Cities and inns can be passed through, whoever owns
// them, but their own hexes are not part of anyone's zone (the designer on the forum).
export function zoneFrom(land: Land, settled: readonly HexId[], reach: Reach): Set<HexId> {
    const zone = onFoot(land, settled, reach.steps)
    if (reach.sails) for (const hex of bySea(land, settled)) zone.add(hex)
    return new Set([...zone].filter((hex) => !land.isSettled(hex)))
}
