import { describe, expect, it } from 'vitest'
import {
    hasManualStagedSelection,
    popHighestManualStagedSelection,
    setStagedSelectionValue
} from '@tabletop/frontend-components'
import { PyramidColor, PyramidSize } from '@tabletop/homeworlds'
import {
    HomeworldStageOrder,
    type HomeworldSelection,
    type HomeworldSelectionValues,
    ShipPower,
    TurnStageOrder,
    type TurnSelection,
    type TurnSelectionValues,
    withPower,
    withShip,
    withShipColor,
    withStar
} from './selection.js'

const popTurn = (selection: TurnSelection) =>
    popHighestManualStagedSelection<TurnSelectionValues>(selection, TurnStageOrder).nextState
const popHomeworld = (selection: HomeworldSelection) =>
    popHighestManualStagedSelection<HomeworldSelectionValues>(selection, HomeworldStageOrder)
        .nextState

const LARGE_YELLOW = { color: PyramidColor.Yellow, size: PyramidSize.Large }
const MEDIUM_BLUE = { color: PyramidColor.Blue, size: PyramidSize.Medium }

describe('The turn selection', () => {
    it('throws for a stage outside its stage order', () => {
        expect(() =>
            setStagedSelectionValue<Record<string, string>, string>(
                {},
                TurnStageOrder,
                'notAStage',
                'x',
                'manual'
            )
        ).toThrow(/does not exist in stage order/)
    })

    it('choosing another ship clears the power chosen for the first', () => {
        const chosen = withPower(withShip({}, 4), ShipPower.Trade, 'manual')
        expect(withShip(chosen, 9)).toEqual({ ship: { value: 9, source: 'manual' } })
    })

    it('Undo takes back a chosen power, then the ship', () => {
        const chosen = withPower(withShip({}, 4), ShipPower.Capture, 'manual')
        const once = popTurn(chosen)
        expect(once).toEqual({ ship: { value: 4, source: 'manual' } })
        expect(popTurn(once)).toEqual({})
    })

    it('Undo passes over a power chosen for the player, taking back the ship', () => {
        const chosen = withPower(withShip({}, 4), ShipPower.Travel, 'auto')
        expect(popTurn(chosen)).toEqual({})
        expect(hasManualStagedSelection<TurnSelectionValues>(popTurn(chosen), TurnStageOrder)).toBe(
            false
        )
    })
})

describe('The homeworld selection', () => {
    it('throws for a stage outside its stage order', () => {
        expect(() =>
            setStagedSelectionValue<Record<string, string>, string>(
                {},
                HomeworldStageOrder,
                'notAStage',
                'x',
                'manual'
            )
        ).toThrow(/does not exist in stage order/)
    })

    it('another star pushed lets go of the ship chosen after the stars', () => {
        const chosen = withShipColor(withStar({}, LARGE_YELLOW), PyramidColor.Green)
        const pushed = withStar(chosen, MEDIUM_BLUE)
        expect(pushed.shipColor).toBeUndefined()
        expect(pushed.stars?.value).toEqual([LARGE_YELLOW, MEDIUM_BLUE])
    })

    it('Undo takes back the ship, then each star in turn', () => {
        const chosen = withShipColor(
            withStar(withStar({}, LARGE_YELLOW), MEDIUM_BLUE),
            PyramidColor.Green
        )
        const noShip = popHomeworld(chosen)
        expect(noShip.shipColor).toBeUndefined()
        expect(noShip.stars?.value).toEqual([LARGE_YELLOW, MEDIUM_BLUE])
        const oneStar = popHomeworld(noShip)
        expect(oneStar.stars?.value).toEqual([LARGE_YELLOW])
        expect(popHomeworld(oneStar)).toEqual({})
    })
})
