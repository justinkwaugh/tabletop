// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
    ActionType,
    BuildingType,
    Good,
    Phase,
    RoadsAndBoatsRuntime
} from '@tabletop/roads-and-boats'
import { recordedAction } from '../../testing/actions.js'
import { scenario } from '../../testing/scenarios.js'
import { lostWords } from './planWords.js'

const state = scenario('online-wait-for-others')
const transporterId = 'ann:7'
const goods = [{ good: Good.Boards, count: 2 }]

const LOST: Partial<Record<ActionType, [details: Record<string, unknown>, words: string]>> = {
    [ActionType.MoveGoods]: [
        { transporterId, from: '1,4/0', to: transporterId, goods },
        'The donkey can no longer load 2 boards.'
    ],
    [ActionType.Move]: [{ transporterId, path: [] }, 'The donkey can no longer go there.'],
    [ActionType.Fly]: [{ transporterId }, 'The donkey can no longer fly there.'],
    [ActionType.DropGoods]: [{ transporterId }, 'The donkey can no longer drop its goods there.'],
    [ActionType.LandPlane]: [{ transporterId }, 'The donkey can no longer land there.'],
    [ActionType.TakeTrain]: [{ transporterId }, 'The donkey can no longer take that train.'],
    [ActionType.Board]: [
        { transporterId, carrierId: 'ann:9' },
        'The donkey can no longer go onto the raft.'
    ],
    [ActionType.Unload]: [{ transporterId }, 'The donkey can no longer be unloaded there.'],
    [ActionType.Build]: [
        { building: BuildingType.OilRig },
        'You can no longer build an oil rig there.'
    ],
    [ActionType.DigShaft]: [{}, 'You can no longer dig a new mine shaft there.'],
    [ActionType.BuildRoad]: [{}, 'You can no longer build that road.'],
    [ActionType.BuildPowerLine]: [{}, 'You can no longer build that power line.'],
    [ActionType.BuildBridge]: [{}, 'You can no longer build that bridge.'],
    [ActionType.BuildWall]: [{}, 'You can no longer build that wall.'],
    [ActionType.BreakWall]: [{}, 'You can no longer break that wall.'],
    [ActionType.Strengthen]: [{}, 'You can no longer strengthen that building.'],
    [ActionType.BombBuilding]: [{}, 'You can no longer bomb that building.'],
    [ActionType.BuyBrick]: [{}, 'You can no longer pay for the bricks you planned.'],
    [ActionType.EndPhase]: [{ phase: Phase.Movement }, 'You cannot finish moving yet.']
}

describe('what a plan can no longer do', () => {
    // Whoever cannot pay for a brick any more has none to pass on either.
    const plannable = Object.values(ActionType).filter(
        (type) =>
            type !== ActionType.PassWonder &&
            RoadsAndBoatsRuntime.planning?.canPlan(recordedAction(type, 'ann'))
    )

    it.each(plannable)('is told for %s', (type) => {
        const [details, words] = LOST[type] ?? [{}, undefined]
        expect(lostWords(state, recordedAction(type, 'ann', details))).toBe(words)
    })

    it('tells unloading and passing on apart', () => {
        const words = (from: string, to: string) => {
            const details = { transporterId, from, to, goods }
            return lostWords(state, recordedAction(ActionType.MoveGoods, 'ann', details))
        }
        expect(words(transporterId, '0,4/0')).toBe(
            'The donkey can no longer unload 2 boards there.'
        )
        expect(words(transporterId, 'ann:8')).toBe('The donkey can no longer pass on 2 boards.')
    })
})
