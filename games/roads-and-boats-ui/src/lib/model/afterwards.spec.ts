// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ActionType } from '@tabletop/roads-and-boats'
import { recordedAction } from '../../testing/actions.js'
import { scenario } from '../../testing/scenarios.js'
import { followUp } from './afterwards.js'

describe('what is in hand after a Redo', () => {
    const state = scenario('movement')
    const [mover, carrier] = state.transporters
    const tileOf = (place: string) => place.split('/')[0]

    it.each([
        ActionType.Move,
        ActionType.Fly,
        ActionType.DropGoods,
        ActionType.LandPlane,
        ActionType.TakeTrain,
        ActionType.Unload,
        ActionType.MoveGoods,
        ActionType.OfferExchange
    ])('follows the transporter of %s to where it is', (type) => {
        const action = recordedAction(type, 'ann', { transporterId: mover.id })
        expect(followUp(action, state)).toEqual({ tile: tileOf(mover.place), hand: mover.id })
    })

    it('goes on with the carrier once a transporter is on board', () => {
        const action = recordedAction(ActionType.Board, 'ann', {
            transporterId: mover.id,
            carrierId: carrier.id
        })
        expect(followUp(action, state)?.hand).toBe(carrier.id)
    })

    it('leaves the look alone after anything else, or when the transporter is gone', () => {
        expect(followUp(recordedAction(ActionType.EndPhase, 'ann'), state)).toBeUndefined()
        const gone = recordedAction(ActionType.Move, 'ann', { transporterId: 'ann:99' })
        expect(followUp(gone, state)).toBeUndefined()
    })
})
