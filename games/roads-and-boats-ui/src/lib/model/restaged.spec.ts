import { describe, expect, it } from 'vitest'
import { ActionType } from '@tabletop/roads-and-boats'
import { undoableStagedSelection } from '@tabletop/frontend-components'
import { recordedAction } from '../../testing/actions.js'
import { restaged } from './restaged.js'
import { STAGES, type Selection } from './stagedSelection.js'

const did = (type: ActionType) => recordedAction(type, 'ann', { transporterId: 'ann:1' })

describe('what an Undo puts back in hand', () => {
    it.each([
        ActionType.Move,
        ActionType.MoveGoods,
        ActionType.Unload,
        ActionType.Flee,
        ActionType.Fly,
        ActionType.DropGoods,
        ActionType.LandPlane,
        ActionType.Board
    ])('gives back the transporter of %s', (type) => {
        expect(restaged(did(type))?.hand?.value).toBe('ann:1')
    })

    it.each([ActionType.Move, ActionType.Fly, ActionType.TakeTrain])(
        'keeps the geese that went along with %s',
        (type) => {
            const action = recordedAction(type, 'ann', { transporterId: 'ann:1', geese: 2 })
            expect(restaged(action)?.geese?.value).toBe(2)
            expect(restaged({ ...action, ...{ geese: 0 } })?.geese).toBeUndefined()
        }
    )

    it('gives back the choice of boats to give up', () => {
        const transporterIds = ['ann:1', 'ann:4']
        const gaveUp = recordedAction(ActionType.GiveUpBoats, 'ann', { transporterIds })
        expect(restaged(gaveUp)?.boats?.value).toEqual(transporterIds)
    })

    it('stays with the train after a ride', () => {
        const selection = restaged(did(ActionType.TakeTrain))
        expect(selection?.hand?.value).toBe('ann:1')
        expect(selection?.mode?.value).toEqual({ kind: 'train' })
    })

    it('puts nothing in hand after anything else', () => {
        expect(restaged(did(ActionType.EndPhase))).toBeUndefined()
        expect(restaged(did(ActionType.BuyBrick))).toBeUndefined()
    })

    it('leaves nothing of its own for another Undo to take back', () => {
        let selection: Selection = restaged(did(ActionType.Move)) ?? {}
        const staged = undoableStagedSelection(
            STAGES,
            () => selection,
            (next) => (selection = next)
        )
        expect(staged.hasManual()).toBe(false)
    })
})
