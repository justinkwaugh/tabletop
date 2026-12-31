// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
    ActionType,
    BuildingType,
    Good,
    Phase,
    RoadsAndBoatsRuntime,
    TransporterKind,
    edgeOfLane
} from '@tabletop/roads-and-boats'
import { recordedAction } from '../../testing/actions.js'
import { scenario } from '../../testing/scenarios.js'
import { lostWords, waitingSteps } from './planWords.js'

const state = scenario('online-wait-for-others')
const transporterId = 'ann:7'
const goods = [{ good: Good.Boards, count: 2 }]

const LOST: Partial<Record<ActionType, [details: Record<string, unknown>, words: string]>> = {
    [ActionType.Produce]: [{ good: Good.Boards }, 'You can no longer make boards there.'],
    [ActionType.MakeTransporter]: [{}, 'You can no longer make a transporter there.'],
    [ActionType.Research]: [{}, 'You can no longer do that research.'],
    [ActionType.UpgradeFactory]: [{}, 'You can no longer improve that factory.'],
    [ActionType.BreedDonkeys]: [{}, 'You can no longer breed donkeys there.'],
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
    [ActionType.BuyBrick]: [{}, 'You can build something before you lay the bricks you planned.'],
    [ActionType.EndPhase]: [{ phase: Phase.Movement }, 'You cannot finish moving yet.']
}

// Whoever cannot pay for a brick any more has none to pass on either.
const plannable = Object.values(ActionType).filter(
    (type) =>
        type !== ActionType.PassWonder &&
        RoadsAndBoatsRuntime.planning?.canPlan(recordedAction(type, 'ann'))
)

describe('what a plan can no longer do', () => {
    it.each(plannable)('is told for %s', (type) => {
        const [details, words] = LOST[type] ?? [{}, undefined]
        expect(lostWords(state, recordedAction(type, 'ann', details))).toBe(words)
    })

    it('is about the price once the player is at the wonder', () => {
        const atWonder = scenario('online-wait-for-others')
        atWonder.getPlayerState('ann').phase = Phase.Wonder
        expect(lostWords(atWonder, recordedAction(ActionType.BuyBrick, 'ann'))).toBe(
            'You can no longer pay for the bricks you planned.'
        )
    })

    it('can be told of a transporter that is not there any more', () => {
        const words = (type: ActionType) => {
            const details = { transporterId: 'ann:19', carrierId: 'ann:20', path: [] }
            return lostWords(state, recordedAction(type, 'ann', details))
        }
        expect(words(ActionType.Move)).toBe('The transporter can no longer go there.')
        expect(words(ActionType.Board)).toBe(
            'The transporter can no longer go onto the transporter.'
        )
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

describe('what waits in a plan', () => {
    const told = (...actions: ReturnType<typeof recordedAction>[]) =>
        waitingSteps(
            state,
            state.land(),
            actions.map((action) => ({ action }))
        ).map(({ kind, words }) => [kind, ...words])
    const mint = '1,4/0'
    const drive = (id: string) =>
        recordedAction(ActionType.Move, 'ann', { transporterId: id, path: [{ place: mint }] })

    it('is told together for what one transporter does in a row', () => {
        const load = { transporterId, from: mint, to: transporterId, goods }
        expect(
            told(
                drive(transporterId),
                recordedAction(ActionType.MoveGoods, 'ann', load),
                drive('ann:8'),
                drive(transporterId)
            )
        ).toEqual([
            [TransporterKind.Donkey, 'go to the mint on the pasture', 'load 2 boards'],
            [state.transporter('ann:8').kind, 'go to the mint on the pasture'],
            [TransporterKind.Donkey, 'go to the mint on the pasture']
        ])
    })

    it('names the end of a phase', () => {
        const end = recordedAction(ActionType.EndPhase, 'ann', { phase: Phase.Movement })
        expect(told(end)).toEqual([[undefined, 'finish moving']])
    })

    it('has words for everything that can be planned, without pointing at anything', () => {
        const [lane] = state.roads
        const edge = edgeOfLane(lane)
        const goals: Partial<Record<ActionType, Record<string, unknown>>> = {
            [ActionType.Fly]: { to: '1,4' },
            [ActionType.DropGoods]: { to: mint },
            [ActionType.LandPlane]: { to: mint },
            [ActionType.TakeTrain]: { to: { place: mint } },
            [ActionType.Unload]: { at: { place: mint } },
            [ActionType.BuildRoad]: { lane },
            [ActionType.BuildPowerLine]: { lane },
            [ActionType.BuildBridge]: { bridge: mint },
            [ActionType.BuildWall]: { edge },
            [ActionType.BreakWall]: { edge }
        }
        for (const type of plannable) {
            const details = { ...LOST[type]?.[0], ...goals[type] }
            const [, ...words] = told(recordedAction(type, 'ann', details)).flat()
            expect(words.join()).toMatch(/\w/)
            expect(words.join()).not.toMatch(/\b(that|there)\b/)
        }
        expect(told(recordedAction(ActionType.PassWonder, 'ann')).flat()).toContain(
            'lay no more bricks'
        )
    })

    it('has a transporter that is still to be made', () => {
        expect(told(drive('ann:19'))).toEqual([[undefined, 'go to the mint on the pasture']])
    })
})
