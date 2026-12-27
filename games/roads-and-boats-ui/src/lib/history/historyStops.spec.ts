// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { isStartTurn } from '@tabletop/roads-and-boats'
import { scenarioActions } from '../../testing/scenarios.js'
import { haltsHistory, sinceLastHalt } from './historyStops.js'

const actions = scenarioActions('turn-five')
const passes = (action: GameAction) =>
    !haltsHistory(action) && action.source === ActionSource.System

describe('stepping through a game', () => {
    it('halts at a turn that opens with new goods, and at no other', () => {
        const turns = actions.filter(isStartTurn)
        const productive = turns.filter(
            ({ metadata }) => metadata && metadata.output.length + metadata.unattended.length > 0
        )
        expect(productive.length).toBeGreaterThan(0)
        expect(productive.length).toBeLessThan(turns.length)
        expect(actions.filter(haltsHistory)).toEqual(productive)
    })

    it('tells every Action in exactly one step', () => {
        const steps = []
        let rest = actions
        while (rest.length > 0) {
            const step = sinceLastHalt(rest, passes)
            steps.unshift(...step)
            rest = rest.slice(0, rest.length - step.length)
        }
        expect(steps).toEqual(actions)
    })
})
