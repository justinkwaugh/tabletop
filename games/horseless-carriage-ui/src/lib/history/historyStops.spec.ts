// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import {
    isCloseMarket,
    isFinishBuild,
    isGrowDemand,
    isPrintBrochures,
    isStartYear
} from '@tabletop/horseless-carriage'
import { scenarioActions } from '../../testing/scenarios.js'
import { haltsHistory, sinceLastHalt } from './historyStops.js'

const played = scenarioActions('building-year-3')

describe('stepping through a game', () => {
    it('halts where a factory is shown and where the cards lie open', () => {
        for (const isStop of [isFinishBuild, isGrowDemand]) {
            const stops = played.filter((action) => isStop(action))
            expect(stops.length).toBeGreaterThan(0)
            expect(stops.every(haltsHistory)).toBe(true)
        }
    })

    it('passes by what only follows from the rules', () => {
        for (const isPassing of [isPrintBrochures, isCloseMarket, isStartYear]) {
            const passing = played.filter((action) => isPassing(action))
            expect(passing.length).toBeGreaterThan(0)
            expect(passing.some(haltsHistory)).toBe(false)
        }
    })

    it('tells every action in exactly one step', () => {
        const passes = (action: GameAction) =>
            !haltsHistory(action) && action.source === ActionSource.System
        const steps: GameAction[] = []
        let rest = played
        while (rest.length > 0) {
            const step = sinceLastHalt(rest, passes)
            steps.unshift(...step)
            rest = rest.slice(0, rest.length - step.length)
        }
        expect(steps).toEqual(played)
    })
})
