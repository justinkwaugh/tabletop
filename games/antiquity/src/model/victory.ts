import * as Type from 'typebox'
import { BUILDING_TYPES } from '../components/buildings.js'
import { FOODS, LUXURIES } from '../components/goods.js'
import { CONDITION_SAINTS, Saint, type OwnConditionSaint } from '../components/saints.js'
import { CHRISTOFORI_EACH, MARIA_CONDITIONS, NICOLO_MEN } from '../components/setup.js'
import type { HydratedEstate } from './estate.js'
import type { HydratedAntiquityGameState } from './gameState.js'
import type { HexId } from './hexes.js'
import type { Land } from './land.js'
import type { HydratedAntiquityPlayerState } from './playerState.js'

export type Progress = {
    saint: Saint
    have: number
    need: number
    met: boolean
    target?: { playerId: string; missing: HexId[] }
}

function counted(saint: Saint, have: number, need: number): Progress {
    return { saint, have, need, met: have >= need }
}

function collected(estate: HydratedEstate): Progress {
    const kinds = [...FOODS, ...LUXURIES]
    const have = kinds.reduce(
        (sum, good) => sum + Math.min(CHRISTOFORI_EACH, estate.goods[good]),
        0
    )
    return counted(Saint.Christofori, have, kinds.length * CHRISTOFORI_EACH)
}

function enclosing(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState,
    land: Land
): Progress {
    const mine = state.zone(player.playerId, land)
    const targets = state.players
        .filter(({ playerId }) => playerId !== player.playerId)
        .map(({ playerId }) => {
            const theirs = state.zone(playerId, land)
            const missing = [...theirs].filter((hex) => !mine.has(hex))
            return { playerId, missing, size: theirs.size }
        })
        .toSorted((a, b) => a.missing.length - b.missing.length)
    const [closest] = targets
    if (!closest) return counted(Saint.Giorgio, 0, 1)
    const { playerId, missing, size } = closest
    return {
        saint: Saint.Giorgio,
        have: size - missing.length,
        need: size,
        met: missing.length === 0,
        target: { playerId, missing }
    }
}

export function conditionProgress(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState,
    saint: OwnConditionSaint,
    land: Land = state.countryside.survey()
): Progress {
    const estate = player.cities
    switch (saint) {
        case Saint.Nicolo:
            return counted(saint, estate.men(), NICOLO_MEN)
        case Saint.Barbara:
            return counted(saint, estate.soundTypes().length, BUILDING_TYPES.length)
        case Saint.Christofori:
            return collected(estate)
        case Saint.Giorgio:
            return enclosing(state, player, land)
    }
}

export function saintProgress(
    state: HydratedAntiquityGameState,
    player: HydratedAntiquityPlayerState,
    saint: Saint,
    land: Land = state.countryside.survey()
): Progress {
    if (saint !== Saint.Maria) return conditionProgress(state, player, saint, land)
    const met = CONDITION_SAINTS.filter(
        (condition) => conditionProgress(state, player, condition, land).met
    )
    return counted(saint, met.length, MARIA_CONDITIONS)
}

export function emptyHexes(
    state: HydratedAntiquityGameState,
    playerId: string,
    land: Land = state.countryside.survey()
): number {
    return [...state.zone(playerId, land)].filter((hex) => land.isEmpty(hex)).length
}

export type Verdict = Type.Static<typeof Verdict>
export const Verdict = Type.Object({
    fulfilled: Type.Array(
        Type.Object({
            playerId: Type.String(),
            saint: Type.Enum(Saint),
            conditions: Type.Array(Type.Enum(Saint)),
            empty: Type.Integer()
        })
    ),
    winnerIds: Type.Array(Type.String()),
    allLost: Type.Boolean()
})

export function judge(state: HydratedAntiquityGameState): Verdict {
    const land = state.countryside.survey()
    const contenders = state.contenders()
    const fulfilled = contenders.flatMap((player) => {
        const saint = player.estate.saint()
        if (!saint || !saintProgress(state, player, saint, land).met) return []
        const conditions =
            saint === Saint.Maria
                ? CONDITION_SAINTS.filter(
                      (condition) => conditionProgress(state, player, condition, land).met
                  )
                : [saint]
        const empty = emptyHexes(state, player.playerId, land)
        return [{ playerId: player.playerId, saint, conditions, empty }]
    })
    const most = Math.max(...fulfilled.map(({ empty }) => empty))
    return {
        fulfilled,
        winnerIds: fulfilled.filter(({ empty }) => empty === most).map(({ playerId }) => playerId),
        allLost: contenders.length === 0
    }
}
