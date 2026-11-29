import { assertExists } from '@tabletop/common'
import {
    HexKind,
    hexIncome,
    isDeveloped,
    printedCost,
    type BoardState,
    type DevelopmentEffect,
    type MapHex
} from '@tabletop/wabash-cannonball'

export type IncomeFigure = { value: number; now: boolean }
export type HexFigures = { cost: number; incomes: IncomeFigure[] }

// What a hex prints: its cost and, on a city, the incomes it may pay with the one it pays now.
export function hexFigures(board: BoardState, hex: MapHex): HexFigures | undefined {
    switch (hex.kind) {
        case HexKind.StartCity:
            return undefined
        case HexKind.Farm:
        case HexKind.Timber:
        case HexKind.Mine:
            return { cost: printedCost(hex.id), incomes: [] }
        case HexKind.IndustrialCity:
            return {
                cost: printedCost(hex.id),
                incomes: [{ value: hexIncome(board, hex.id), now: true }]
            }
        case HexKind.City:
        case HexKind.Chicago: {
            const income = hex.income
            assertExists(income, `${hex.id} prints no income`)
            const developed = isDeveloped(board, hex.id)
            return {
                cost: printedCost(hex.id),
                incomes: [
                    { value: income.undeveloped, now: !developed },
                    { value: income.developed, now: developed }
                ]
            }
        }
    }
}

// A development ring's tag: the money paid to a timber's railroad, or the income each railroad
// there gains.
export function developTag(effects: readonly DevelopmentEffect[]): string {
    const [effect] = effects
    assertExists(effect, 'A developable hex holds a railroad')
    return effect.treasury > 0 ? `$${effect.treasury}` : `+$${effect.income}`
}

export function buildTag(cost: number): string {
    return `$${cost}`
}
