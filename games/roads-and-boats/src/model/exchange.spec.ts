import { describe, expect, it } from 'vitest'
import { isAcceptExchange } from '../actions/exchanging.js'
import { goodsOf } from '../components/goods.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { ActionType } from '../definition/actions.js'
import { Position, type Counts } from '../testing/position.js'
import { simultaneousGroupId } from './groups.js'
import { Phase } from './phases.js'

function handover(from: string, to: string, counts: Counts) {
    return { from, to, goods: goodsOf(counts) }
}

function atSea(phase = Phase.Movement) {
    const position = new Position({ rows: [[0, 's s p']], phase })
    const ann = position.transporter('ann', Kind.Raft, '0,0/0', { cargo: { stone: 3 } })
    const ben = position.transporter('ben', Kind.Raft, '0,0/0', { cargo: { fuel: 1 } })
    const ask = (...handovers: ReturnType<typeof handover>[]) =>
        position.table.act('ann', {
            type: ActionType.OfferExchange,
            transporterId: ann,
            otherId: ben,
            handovers
        })
    const answer = (playerId: string, type: ActionType) =>
        position.table.act(playerId, { type, exchangeId: position.state.exchanges[0].id })
    return { position, ann, ben, ask, answer }
}

describe('exchanges between players', () => {
    it('swaps goods on the open sea once the other player agrees', () => {
        const { position, ann, ben, ask, answer } = atSea()
        ask(handover(ann, ben, { stone: 1 }), handover(ben, ann, { fuel: 1 }))
        expect(position.cargo(ben)).toEqual({ fuel: 1 })
        expect(() => answer('ann', ActionType.AcceptExchange)).toThrow('not asked')
        answer('ben', ActionType.AcceptExchange)
        expect(position.cargo(ann)).toEqual({ stone: 2, fuel: 1 })
        expect(position.cargo(ben)).toEqual({ stone: 1 })
        expect(position.state.exchanges).toEqual([])
        expect(position.table.last(isAcceptExchange).metadata).toMatchObject({
            kind: Kind.Raft,
            place: '0,0/0'
        })
    })

    it('can be declined or taken back', () => {
        const { position, ann, ben, ask, answer } = atSea()
        ask(handover(ann, ben, { stone: 1 }))
        answer('ben', ActionType.DeclineExchange)
        expect(position.state.exchanges).toEqual([])
        ask(handover(ann, ben, { stone: 1 }))
        answer('ann', ActionType.WithdrawExchange)
        expect(position.cargo(ben)).toEqual({ fuel: 1 })
    })

    it('needs room on both sides, and lapses when the goods are gone', () => {
        const { position, ann, ben, ask } = atSea(Phase.Production)
        expect(() => ask(handover(ann, ben, { stone: 4 }))).toThrow('not there')
        expect(() => ask(handover(ann, ben, { stone: 3 }))).toThrow('no room')
        expect(() => ask(handover(ben, ann, { fuel: 1 }))).toThrow('no room')
        position.edit((state) => {
            state.transporter(ben).cargo = []
        })
        ask(handover(ann, ben, { stone: 1 }))
        position.edit((state) => {
            state.transporter(ann).cargo = []
        })
        position.table.act('ann', { type: ActionType.EndPhase, phase: Phase.Production })
        expect(position.state.exchanges).toEqual([])
    })

    it('has a boat ferry goods over a river for another player', () => {
        const position = new Position({ rows: [[0, 'p14 p']] }).drop('0,0/0', { boards: 1 })
        const donkey = position.transporter('ann', Kind.Donkey, '0,0/0')
        const ferry = position.transporter('ben', Kind.Raft, '0,0/r0')
        position.table.act('ann', {
            type: ActionType.OfferExchange,
            transporterId: donkey,
            otherId: ferry,
            handovers: [handover('0,0/0', '0,0/1', { boards: 1 })]
        })
        position.table.act('ben', {
            type: ActionType.AcceptExchange,
            exchangeId: position.state.exchanges[0].id
        })
        expect(position.on('0,0/1')).toEqual({ boards: 1 })
        expect(position.on('0,0/0')).toEqual({})
    })

    it('gives nobody what comes with a transporter that moves after them', () => {
        const position = new Position({ rows: [[0, 'p p p']] })
        const truck = position.transporter('ann', Kind.Wagon, '0,0/0')
        const donkey = position.transporter('ben', Kind.Donkey, '1,0/0', { cargo: { gold: 1 } })
        const offer = (fromId: string, transporterId: string, otherId: string) => () =>
            position.table.act(fromId, {
                type: ActionType.OfferExchange,
                transporterId,
                otherId,
                handovers: [handover(donkey, truck, { gold: 1 })]
            })
        const endPhase = (playerId: string, phase: Phase) =>
            position.table.act(playerId, { type: ActionType.EndPhase, phase })
        position.table.act('ben', {
            type: ActionType.Move,
            transporterId: donkey,
            path: [{ place: '0,0/0' }],
            geese: 0
        })
        expect(offer('ben', donkey, truck)).toThrow('first in the order')
        expect(offer('ann', truck, donkey)).toThrow('first in the order')
        position.drop('0,0/0', { boards: 1 })
        endPhase('ben', Phase.Movement)
        expect(offer('ann', truck, donkey)).toThrow('first in the order')
        endPhase('ann', Phase.Movement)
        offer('ben', donkey, truck)()
        position.table.act('ann', {
            type: ActionType.AcceptExchange,
            exchangeId: position.state.exchanges[0].id
        })
        expect(position.cargo(truck)).toEqual({ gold: 1 })
    })

    it('takes on what somebody ahead has brought, and lets the order stand', () => {
        const position = new Position({ rows: [[0, 'p p p']] })
        const donkey = position.transporter('ann', Kind.Donkey, '1,0/0', { cargo: { gold: 1 } })
        const other = position.transporter('ben', Kind.Donkey, '0,0/0')
        position.edit((state) => (state.getPlayerState('ben').acceptsOrder = false))
        position.table.act('ann', {
            type: ActionType.Move,
            transporterId: donkey,
            path: [{ place: '0,0/0' }],
            geese: 0
        })
        position.table.act('ann', {
            type: ActionType.OfferExchange,
            transporterId: donkey,
            otherId: other,
            handovers: [handover(donkey, other, { gold: 1 })]
        })
        position.table.act('ben', {
            type: ActionType.AcceptExchange,
            exchangeId: position.state.exchanges[0].id
        })
        expect(position.cargo(other)).toEqual({ gold: 1 })
        expect(() => position.table.act('ben', { type: ActionType.CallForOrder })).toThrow(
            'let the order of play stand'
        )
    })

    it('takes nothing off the ground that a third player comes before', () => {
        const position = new Position({ rows: [[0, 'p p']], phase: Phase.Production }, 3)
        position.drop('0,0/0', { gold: 1 })
        const [ann, , cleo] = ['ann', 'ben', 'cleo'].map((playerId) =>
            position.transporter(playerId, Kind.Donkey, '0,0/0')
        )
        position.edit((state) => {
            state.getPlayerState('ben').phase = Phase.Movement
            state.getPlayerState('cleo').phase = Phase.Movement
        })
        const offer = () =>
            position.table.act('ann', {
                type: ActionType.OfferExchange,
                transporterId: ann,
                otherId: cleo,
                handovers: [handover('0,0/0', cleo, { gold: 1 })]
            })
        expect(offer).toThrow('first in the order')
        position.table.act('ben', { type: ActionType.EndPhase, phase: Phase.Movement })
        offer()
    })

    it('is answered at the same time as others play, but no Undo passes the answer', () => {
        const { position, ann, ben, ask, answer } = atSea()
        ask(handover(ann, ben, { stone: 1 }))
        expect(simultaneousGroupId(position.state)).toBeDefined()
        answer('ben', ActionType.DeclineExchange)
        const [offered, declined] = position.table.processed
        expect(offered.simultaneousGroupId).toBeDefined()
        expect(declined.simultaneousGroupId).toBeUndefined()
    })

    it('asks nothing of transporters that do not meet', () => {
        const position = new Position({ rows: [[0, 's s']] })
        const ann = position.transporter('ann', Kind.Raft, '0,0/0')
        const ben = position.transporter('ben', Kind.Raft, '1,0/0', { cargo: { fuel: 1 } })
        const ask = {
            type: ActionType.OfferExchange,
            transporterId: ann,
            otherId: ben,
            handovers: [handover(ben, ann, { fuel: 1 })]
        }
        expect(() => position.table.act('ann', ask)).toThrow('do not meet')
    })
})
