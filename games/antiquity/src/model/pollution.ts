import * as Type from 'typebox'
import { BuildingType } from '../components/buildings.js'
import { DUMP_REDUCTION, POLLUTION_PER_CITY } from '../components/setup.js'
import type { HydratedAntiquityGameState } from './gameState.js'
import type { HexId } from './hexes.js'
import type { Land } from './land.js'
import type { HydratedAntiquityPlayerState } from './playerState.js'

export type PollutionBill = Type.Static<typeof PollutionBill>
export const PollutionBill = Type.Object({
    cities: Type.Integer(),
    fountains: Type.Integer(),
    dump: Type.Boolean(),
    total: Type.Integer()
})

export function pollutionBill(player: HydratedAntiquityPlayerState): PollutionBill {
    const estate = player.cities
    const cities = estate.cityIds.length
    const fountains = estate
        .ofType(BuildingType.Fountain)
        .filter((fountain) => estate.isWorking(fountain)).length
    const dump = estate.works(BuildingType.Dump)
    const relief = fountains + (dump ? DUMP_REDUCTION : 0)
    return {
        cities,
        fountains,
        dump,
        total: Math.max(0, cities * POLLUTION_PER_CITY - relief)
    }
}

export function pollutableHexes(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState,
    land: Land = state.countryside.survey()
): HexId[] {
    const guarded = state.players
        .filter(
            (other) => other.playerId !== player.playerId && other.estate.works(BuildingType.Dump)
        )
        .map((other) => state.zone(other.playerId, land))
    return [...state.zone(player.playerId, land)].filter(
        (hex) => land.isEmpty(hex) && !guarded.some((zone) => zone.has(hex))
    )
}

export function pollutionProblem(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState,
    hexes: readonly HexId[]
): string | undefined {
    const amount = player.pollution?.amount ?? 0
    if (hexes.length !== amount) return `Pollute ${amount} hexes`
    if (new Set(hexes).size < hexes.length) return 'A hex is polluted once'
    const allowed = new Set(pollutableHexes(state, player))
    return hexes.every((hex) => allowed.has(hex)) ? undefined : 'You cannot pollute that hex'
}

export function chargePollution(state: HydratedAntiquityGameState) {
    state.pollutionWaves = 0
    for (const player of state.contenders()) {
        const amount = pollutionBill(player).total
        player.pollution = amount > 0 ? { amount } : undefined
    }
}

// A player short of land may have to put graves on their dump, which opens the land it guarded.
function mayLoseDump(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState,
    land: Land
): boolean {
    if (!player.estate.works(BuildingType.Dump)) return false
    const room = pollutableHexes(state, player, land).length
    const graves = player.gravesDue + Math.max(0, (player.pollution?.amount ?? 0) - room)
    return graves > player.estate.emptySquares().length
}

function wantSameLand(
    state: HydratedAntiquityGameState,
    earlier: HydratedAntiquityPlayerState,
    later: HydratedAntiquityPlayerState,
    land: Land
): boolean {
    const wanted = new Set(pollutableHexes(state, later, land))
    if (pollutableHexes(state, earlier, land).some((hex) => wanted.has(hex))) return true
    if (!mayLoseDump(state, earlier, land) && !mayLoseDump(state, later, land)) return false
    const reached = state.zone(later.playerId, land)
    return [...state.zone(earlier.playerId, land)].some(
        (hex) => land.isEmpty(hex) && reached.has(hex)
    )
}

export function isPolluting(player: HydratedAntiquityPlayerState): boolean {
    return player.pollution !== undefined || player.gravesDue > 0
}

export function readyPolluters(state: HydratedAntiquityGameState): HydratedAntiquityPlayerState[] {
    const land = state.countryside.survey()
    const pending = state.contenders().filter(isPolluting)
    return pending.filter((player, index) => {
        if (player.pollution === undefined || player.pollution.wave !== undefined) return false
        return !pending
            .slice(0, index)
            .some((earlier) => wantSameLand(state, earlier, player, land))
    })
}
