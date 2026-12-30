// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
    isAdvanceExpectations,
    isAdvanceResearch,
    isCloseMarket,
    isPassFocus,
    isPlayCard,
    isPrintBrochures,
    isSellCars,
    isSetFocus,
    isSubmitBuild
} from '@tabletop/horseless-carriage'
import type { GameAction } from '@tabletop/common'
import { scenarioActions } from '../../testing/scenarios.js'
import { YEAR_STEPS } from './yearSteps.js'

const STEPS: [name: string, played: (action: GameAction) => boolean][] = [
    ['Research', (action) => isAdvanceResearch(action)],
    ['Focus', (action) => isSetFocus(action) || isPassFocus(action)],
    ['Building', (action) => isSubmitBuild(action)],
    ['Offices', (action) => isPrintBrochures(action)],
    ['Sales', (action) => isSellCars(action)],
    ['Closing', (action) => isCloseMarket(action)],
    ['Expectations', (action) => isAdvanceExpectations(action)],
    ['Demand', (action) => isPlayCard(action)]
]

describe('the steps of a year', () => {
    it('are named in the order they are played', () => {
        const steps = scenarioActions('end-of-game').flatMap((action) =>
            STEPS.filter(([, isPlayed]) => isPlayed(action)).map(([name]) => name)
        )
        const played = steps.filter((name, index) => name !== steps[index - 1])
        const first = played.indexOf('Research')
        expect(played.slice(first, first + 8)).toEqual(YEAR_STEPS.map(({ name }) => name))
    })
})
