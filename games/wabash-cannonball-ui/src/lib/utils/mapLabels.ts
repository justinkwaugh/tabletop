import { assertExists } from '@tabletop/common'
import {
    HexKind,
    MINE_DEVELOPMENT_GAIN,
    MINE_INCOME,
    TIMBER_DEVELOPMENT_PAYMENT,
    hexIncome,
    isDeveloped,
    occupants,
    startCityRailroad,
    type BoardState,
    type RailroadId,
    type DevelopmentEffect,
    type MapHex
} from '@tabletop/wabash-cannonball'

export enum ValueMark {
    // A white cube with the hex's value now.
    Current = 'Current',
    // The development mark: a hollow square with a dashed purple outline holding the value
    // development gives, blank on a timber.
    Development = 'Development',
    // A development cube on a developed hex: filled purple, with its value (blank on a timber).
    Developed = 'Developed',
    // The money a timber pays when developed.
    Payment = 'Payment'
}

export type ValueItem =
    | { mark: ValueMark.Current; value: number }
    | { mark: ValueMark.Development; value?: number }
    | { mark: ValueMark.Developed; value?: number }
    | { mark: ValueMark.Payment; value: number }

// The railroad cubes a hex shows, in the railroads' order. A start city shows none: its rim is in
// its railroad's colour, and no other railroad ever enters it.
export function hexCubes(board: BoardState, hex: MapHex): RailroadId[] {
    const home = startCityRailroad(hex.id)
    return occupants(board, hex.id).filter((railroadId) => railroadId !== home)
}

// The coins a hex shows: one per printed dollar. A start city prints no cost.
export function coinCount(hex: MapHex): number {
    return hex.cost ?? 0
}

function developableRow(board: BoardState, hex: MapHex, developedValue: number): ValueItem[] {
    return isDeveloped(board, hex.id)
        ? [{ mark: ValueMark.Developed, value: developedValue }]
        : [
              { mark: ValueMark.Current, value: hexIncome(board, hex.id) },
              { mark: ValueMark.Development, value: developedValue }
          ]
}

// The value row under a hex's coins, left to right: its value now and the development mark, or
// the development cube alone once developed.
export function valueRow(board: BoardState, hex: MapHex): ValueItem[] {
    switch (hex.kind) {
        case HexKind.Farm:
        case HexKind.StartCity:
            return []
        case HexKind.Timber:
            return isDeveloped(board, hex.id)
                ? [{ mark: ValueMark.Developed }]
                : [
                      { mark: ValueMark.Development },
                      { mark: ValueMark.Payment, value: TIMBER_DEVELOPMENT_PAYMENT }
                  ]
        case HexKind.Mine:
            return developableRow(board, hex, MINE_INCOME + MINE_DEVELOPMENT_GAIN)
        case HexKind.City: {
            const income = hex.income
            assertExists(income, `${hex.id} prints no income`)
            return developableRow(board, hex, income.developed)
        }
        case HexKind.Chicago:
        case HexKind.IndustrialCity:
            return [{ mark: ValueMark.Current, value: hexIncome(board, hex.id) }]
    }
}

// A development pick's tag: the money paid to a timber's railroad, or the income each railroad
// there gains.
export function developTag(effects: readonly DevelopmentEffect[]): string {
    const [effect] = effects
    assertExists(effect, 'A developable hex holds a railroad')
    return effect.treasury > 0 ? `$${effect.treasury}` : `+$${effect.income}`
}

export function buildTag(cost: number): string {
    return `$${cost}`
}
