// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ActionType, Good, Phase } from '@tabletop/roads-and-boats'
import { goes, hands, movedTogether, type Step } from '../../testing/playedTogether.js'
import { transporterUndo } from './transporterUndo.js'

const PIT = '0,5/0'

const DONKEY = 'ann:7'
const RAFT = 'ann:9'

// The last ones are only planned, as far as the player can plan them.
function undoAfter(
    transporterId: string,
    steps: Step[],
    { planned = 0, scenario }: { planned?: number; scenario?: string } = {}
) {
    const { table, actions } = movedTogether(steps, scenario)
    const plan = actions.slice(actions.length - planned)
    const undo = transporterUndo(
        { ...table, isPlanned: (action) => plan.includes(action) },
        {
            playerId: 'ann',
            actions,
            steps: plan.map((action) => ({ action, position: table.state, status: 'played' }))
        },
        transporterId
    )
    if (undo === undefined) return undefined
    if ('barredBy' in undo) return { barredBy: undo.barredBy.id, waited: undo.waited }
    const { target, kept, along } = undo
    return { target: target.id, kept: kept.map(({ id }) => id), along }
}

const wagonGoes = goes('ann:8', '1,3/0')
const donkeyBrings = [goes(DONKEY, PIT), hands(DONKEY, DONKEY, PIT, Good.Boards)]
const raftLoads = hands(RAFT, PIT, RAFT, Good.Boards)
const elsewhere = hands('cleo:11', '2,7/0', 'cleo:11', Good.Goose)

describe('what one transporter did', () => {
    it('is nothing before it does anything', () => {
        expect(undoAfter(DONKEY, [wagonGoes])).toBeUndefined()
    })

    it('goes back like any other Undo when nobody did anything since', () => {
        expect(undoAfter(DONKEY, [wagonGoes, ...donkeyBrings])).toEqual({
            target: 'step 1',
            kept: [],
            along: []
        })
    })

    it('goes back from between what the others did', () => {
        const steps = [donkeyBrings[0], wagonGoes, donkeyBrings[1], elsewhere, goes(RAFT, '0,6/r0')]
        expect(undoAfter(DONKEY, steps)).toEqual({
            target: 'step 0',
            kept: ['step 1', 'step 4'],
            along: []
        })
    })

    it('takes along who loaded what it brought, from then on', () => {
        const steps = [
            goes('ann:6', '-1,4/0'),
            ...donkeyBrings,
            raftLoads,
            goes('ann:10', '2,4/0'),
            hands(RAFT, RAFT, PIT, Good.Clay)
        ]
        expect(undoAfter(DONKEY, steps)).toEqual({
            target: 'step 1',
            kept: ['step 4'],
            along: [RAFT]
        })
        expect(undoAfter(RAFT, steps)).toEqual({ target: 'step 3', kept: ['step 4'], along: [] })
    })

    it('begins with the phase, whatever it did in the one before', () => {
        const done = { type: ActionType.EndPhase, playerId: 'ann', phase: Phase.Movement }
        expect(undoAfter(DONKEY, [...donkeyBrings, done])).toBeUndefined()
    })
})

describe('what a transporter did that was on board another', () => {
    const passenger = 'ann:8'
    const ashore = {
        type: ActionType.Unload,
        playerId: 'ann',
        transporterId: passenger,
        at: { place: '0,5/0' }
    }
    const wagon = 'ann:7'
    const scenario = 'unload-a-donkey'
    const steps = [ashore, goes(wagon, '1,3/0'), goes(RAFT, '0,6/r0')]

    it('takes along the one that sailed on without it', () => {
        const result = { target: 'step 0', kept: ['step 1'], along: [RAFT] }
        expect(undoAfter(passenger, steps, { scenario })).toEqual(result)
    })

    it('takes it along out of the plan too', () => {
        const result = { target: 'step 0', kept: ['step 1'], along: [RAFT] }
        expect(undoAfter(passenger, steps, { scenario, planned: 1 })).toEqual(result)
        expect(undoAfter(passenger, steps, { scenario, planned: 3 })).toEqual(result)
    })

    it('leaves the one that carried it where it had not sailed on', () => {
        const before = [ashore, goes(wagon, '1,3/0')]
        const result = { target: 'step 0', kept: ['step 1'], along: [] }
        expect(undoAfter(passenger, before, { scenario })).toEqual(result)
        expect(undoAfter(RAFT, [...before, steps[2]], { scenario })).toMatchObject({
            target: 'step 2',
            along: []
        })
    })
})

describe('what one transporter did beside an exchange', () => {
    const offer = {
        type: ActionType.OfferExchange,
        playerId: 'cleo',
        transporterId: 'cleo:6',
        otherId: 'ann:10',
        handovers: [
            { from: 'ann:10', to: 'cleo:6', goods: [{ good: Good.Fuel, count: 1 }] },
            { from: 'cleo:6', to: 'ann:10', goods: [{ good: Good.Gold, count: 1 }] }
        ]
    }

    it('leaves what another one exchanged', () => {
        const [exchange] = movedTogether([offer]).table.state.exchanges
        const accept = {
            type: ActionType.AcceptExchange,
            playerId: 'ann',
            exchangeId: exchange.id
        }
        expect(undoAfter(DONKEY, [donkeyBrings[0], offer, accept])).toMatchObject({
            target: 'step 0',
            kept: ['step 2'],
            along: []
        })
    })
})

describe('what one transporter did with a plan waiting', () => {
    it('leaves the steps of the others in the plan', () => {
        const steps = [donkeyBrings[0], wagonGoes, donkeyBrings[1], goes(RAFT, '0,6/r0')]
        expect(undoAfter(DONKEY, steps, { planned: 2 })).toEqual({
            target: 'step 0',
            kept: ['step 1', 'step 3'],
            along: []
        })
    })

    it('can be all in the plan', () => {
        const steps = [wagonGoes, ...donkeyBrings, goes(RAFT, '0,6/r0')]
        expect(undoAfter(DONKEY, steps, { planned: 3 })).toEqual({
            target: 'step 1',
            kept: ['step 3'],
            along: []
        })
    })

    it('takes along whose planned steps no longer work', () => {
        const steps = [...donkeyBrings, wagonGoes, raftLoads]
        expect(undoAfter(DONKEY, steps, { planned: 2 })).toEqual({
            target: 'step 0',
            kept: ['step 2'],
            along: [RAFT]
        })
    })
})

describe('what one transporter did in a turn planned from its production on', () => {
    const scenario = 'production'
    const loads = hands(DONKEY, '0,4/0', DONKEY, Good.Boards)
    const done = { type: ActionType.EndPhase, playerId: 'ann', phase: Phase.Production }
    const steps = [loads, done, wagonGoes, goes(DONKEY, PIT), goes('ann:6', '-1,4/0')]

    it('goes back to where the movement began', () => {
        expect(undoAfter(DONKEY, steps, { planned: 5, scenario })).toEqual({
            target: 'step 3',
            kept: ['step 0', 'step 1', 'step 2', 'step 4'],
            along: []
        })
    })

    it('is nothing when it did something in the production only', () => {
        const others = [loads, done, wagonGoes]
        expect(undoAfter(DONKEY, others, { planned: 3, scenario })).toBeUndefined()
    })
})

describe('what one transporter did that another player went on from', () => {
    it('stays when they had waited for it', () => {
        const unloads = hands('ben:10', 'ben:10', '1,2/0', Good.Boards)
        const steps = [wagonGoes, goes(RAFT, '0,6/r0'), unloads]
        expect(undoAfter(RAFT, steps)).toEqual({ barredBy: 'step 2', waited: true })
        expect(undoAfter('ann:8', steps)).toMatchObject({ target: 'step 0', along: [] })
    })

    it('stays when no Undo goes back past what they did', () => {
        const { table, actions } = movedTogether([...donkeyBrings, elsewhere])
        const [, , theirs] = actions
        theirs.simultaneousGroupId = 'another'
        const turn = { playerId: 'ann', actions, steps: [] }
        expect(transporterUndo(table, turn, DONKEY)).toEqual({ barredBy: theirs })
    })
})
