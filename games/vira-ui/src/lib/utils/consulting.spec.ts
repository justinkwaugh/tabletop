import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType, MachineState, type CompletedTrick, type Trick } from '@tabletop/vira'
import { consultableActionIds, mayConsultDiscards } from './consulting.js'

function table(machineState: MachineState, trick?: Trick, tricks: CompletedTrick[] = []) {
    return { machineState, trick, tricks }
}

function action(id: string, type: ActionType, playerId?: string): GameAction {
    return {
        id,
        gameId: 'g',
        type,
        source: ActionSource.User,
        ...(playerId === undefined ? {} : { playerId })
    }
}

const actions = [
    action('x1', ActionType.Exchange, 'ana'),
    action('p1', ActionType.PlayCard, 'ana'),
    action('d2', ActionType.DealHand),
    action('x2', ActionType.Exchange, 'ana'),
    action('x3', ActionType.Exchange, 'bo'),
    action('v2', ActionType.Discard, 'ana')
]

describe('consulting discards', () => {
    it('lets a player see only their own exchanges and discards of the hand being played', () => {
        expect([...consultableActionIds(actions, 'ana', true)]).toEqual(['x2', 'v2'])
        expect([...consultableActionIds(actions, 'bo', true)]).toEqual(['x3'])
    })

    it('shows none once the first card is led, in History View or to a spectator', () => {
        expect(consultableActionIds(actions, 'ana', false).size).toBe(0)
        expect(consultableActionIds(actions, undefined, true).size).toBe(0)
    })

    it('is allowed from the declarer’s first exchange until the first card is led', () => {
        const lead = { playerId: 'ana', cardId: 'hearts-A' }
        const firstTrick = {
            plays: [
                lead,
                { playerId: 'bo', cardId: 'hearts-2' },
                { playerId: 'cy', cardId: 'hearts-3' }
            ],
            winnerId: 'ana'
        }
        expect(mayConsultDiscards(table(MachineState.Bidding))).toBe(false)
        expect(mayConsultDiscards(table(MachineState.Exchanging))).toBe(true)
        expect(mayConsultDiscards(table(MachineState.OpponentsExchanging))).toBe(true)
        expect(
            mayConsultDiscards(table(MachineState.Playing, { leaderId: 'ana', plays: [] }))
        ).toBe(true)
        expect(
            mayConsultDiscards(table(MachineState.Playing, { leaderId: 'ana', plays: [lead] }))
        ).toBe(false)
        expect(
            mayConsultDiscards(
                table(MachineState.Playing, { leaderId: 'ana', plays: [] }, [firstTrick])
            )
        ).toBe(false)
    })
})
