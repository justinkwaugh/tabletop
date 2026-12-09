import * as Type from 'typebox'
import { assert, assertExists } from '@tabletop/common'
import { DETROIT, HexKind, MAP_HEXES, isMapHex, mapHex, type HexId } from '../components/map.js'
import { RailroadId } from '../components/railroads.js'
import {
    DEVELOPMENT_CUBES,
    INDUSTRIAL_CITY_TRACKS,
    MINE_DEVELOPMENT_GAIN,
    TIMBER_DEVELOPMENT_PAYMENT,
    industrialCityAt,
    industrialIncome,
    type IndustrialCity
} from '../components/rules.js'
import { isDeveloped, occupants, type BoardState } from './network.js'

export type DevelopmentEffect = Type.Static<typeof DevelopmentEffect>
export const DevelopmentEffect = Type.Object({
    railroadId: Type.Enum(RailroadId),
    income: Type.Integer(),
    treasury: Type.Integer()
})

const NEVER_DEVELOPED_KINDS: readonly HexKind[] = [HexKind.Farm, HexKind.Chicago, HexKind.StartCity]

export function developmentCubesLeft(board: BoardState): number {
    return DEVELOPMENT_CUBES - board.developed.length
}

function industryHasNextBox(board: BoardState, city: IndustrialCity): boolean {
    return board.industry[city] < INDUSTRIAL_CITY_TRACKS[city].length - 1
}

function industryStep(board: BoardState, city: IndustrialCity): number {
    const step = board.industry[city]
    return industrialIncome(city, step + 1) - industrialIncome(city, step)
}

// Development: a hex with a railroad in it, each kind as the rules allow.
export function developmentRefusal(board: BoardState, hexId: HexId): string | undefined {
    if (!isMapHex(hexId)) {
        return 'There is no such hex'
    }
    const kind = mapHex(hexId).kind
    if (NEVER_DEVELOPED_KINDS.includes(kind)) {
        return 'That hex is never developed'
    }
    if (occupants(board, hexId).length === 0) {
        return 'No railroad has track there'
    }
    if (kind === HexKind.IndustrialCity) {
        return industryHasNextBox(board, industrialCityAt(hexId))
            ? undefined
            : 'That industrial city is at its last box'
    }
    return isDeveloped(board, hexId) ? 'That hex is already developed' : undefined
}

export function isDevelopable(board: BoardState, hexId: HexId): boolean {
    return developmentRefusal(board, hexId) === undefined
}

export function developableHexes(board: BoardState): HexId[] {
    return MAP_HEXES.filter((hex) => isDevelopable(board, hex.id)).map((hex) => hex.id)
}

function gainPerRailroad(board: BoardState, hexId: HexId): Omit<DevelopmentEffect, 'railroadId'> {
    const hex = mapHex(hexId)
    switch (hex.kind) {
        case HexKind.Timber:
            return { income: 0, treasury: TIMBER_DEVELOPMENT_PAYMENT }
        case HexKind.Mine:
            return { income: MINE_DEVELOPMENT_GAIN, treasury: 0 }
        case HexKind.IndustrialCity:
            return { income: industryStep(board, industrialCityAt(hexId)), treasury: 0 }
        case HexKind.City: {
            const income = hex.income
            assertExists(income, `${hexId} prints no income`)
            return { income: income.developed - income.undeveloped, treasury: 0 }
        }
        case HexKind.Farm:
        case HexKind.Chicago:
        case HexKind.StartCity:
            throw new Error(`${hexId} is never developed`)
    }
}

// Development: what each railroad in the developed hex gains.
export function developmentEffects(board: BoardState, hexId: HexId): DevelopmentEffect[] {
    assert(isDevelopable(board, hexId), `${hexId} cannot be developed`)
    const gain = gainPerRailroad(board, hexId)
    return occupants(board, hexId).map((railroadId) => ({ railroadId, ...gain }))
}

// General Dividends: Detroit's step needs no railroad there.
export function detroitStepGains(board: BoardState): DevelopmentEffect[] {
    assert(industryHasNextBox(board, DETROIT), 'Detroit is at its last box')
    const income = industryStep(board, DETROIT)
    return occupants(board, DETROIT).map((railroadId) => ({ railroadId, income, treasury: 0 }))
}
