import { describe, expect, it } from 'vitest'
import {
    ActionRelation,
    isOtherPlayersGroupAction,
    redoStandsThrough,
    relationTo,
    RelationRules,
    RedoRule,
    type RelatedAction
} from './actionRelations.js'
import { CALL_GAME_ACTION_TYPE } from './callGame.js'
import { ActionSource } from './gameAction.js'
import { isPlayedAgain, playerUndoRestriction, PlayerUndoRestriction } from './playerUndo.js'

const mine = { playerId: 'a', simultaneousGroupId: 'g' }
const user = (action: Partial<RelatedAction>): RelatedAction => ({
    type: 'move',
    source: ActionSource.User,
    ...action
})
const system = (action: Partial<RelatedAction> = {}): RelatedAction => ({
    type: 'result',
    source: ActionSource.System,
    ...action
})
const history = (...actions: RelatedAction[]) =>
    [user(mine), ...actions].map((action, index) => ({ ...action, id: `${index}`, index }))

const examples: Record<ActionRelation, RelatedAction[]> = {
    [ActionRelation.Stands]: [
        user({ playerId: 'b', outOfTurn: true }),
        user({ playerId: 'a', outOfTurn: true })
    ],
    [ActionRelation.Beside]: [user({ playerId: 'b', simultaneousGroupId: 'g' })],
    [ActionRelation.OwnBeside]: [user(mine)],
    [ActionRelation.Planned]: [user(mine)],
    [ActionRelation.Own]: [
        user({ playerId: 'a' }),
        user({ playerId: 'a', simultaneousGroupId: 'h' }),
        user({ playerId: 'a', outOfTurn: true, sequenced: true })
    ],
    [ActionRelation.After]: [
        user({ playerId: 'b' }),
        user({ playerId: 'b', simultaneousGroupId: 'h' }),
        user({ playerId: 'b', outOfTurn: true, sequenced: true })
    ],
    [ActionRelation.Instructed]: [system({ playerId: 'a', instructedBy: 'stock' })],
    [ActionRelation.OthersInstructed]: [system({ playerId: 'b', instructedBy: 'stock' })],
    [ActionRelation.Result]: [
        system(),
        system({ playerId: 'b', simultaneousGroupId: 'g' }),
        user({ playerId: undefined })
    ]
}

const cases = Object.values(ActionRelation).flatMap((relation) =>
    examples[relation].map((action) => ({ relation, action }))
)
const seenFrom = (relation: ActionRelation) =>
    relation === ActionRelation.Planned ? { ...mine, midTurnStepIds: new Set(['1']) } : mine

describe('Action Relations', () => {
    it.each(cases)('sees %j as itself', ({ relation, action }) => {
        expect(relationTo(seenFrom(relation), history(action), 1)).toBe(relation)
    })

    it('takes a declaration that acted for a move of its Player', () => {
        const declared = user({ playerId: 'b', outOfTurn: true })
        expect(relationTo(mine, history(declared, system()), 1)).toBe(ActionRelation.After)
        expect(relationTo(mine, history({ ...declared, playerId: 'a' }, system()), 1)).toBe(
            ActionRelation.Own
        )
    })

    it.each(cases)('answers Undo and Redo by the table for %j', ({ relation, action }) => {
        const rule = RelationRules[relation]
        const actions = history(action)
        expect(playerUndoRestriction(actions, mine, 'a')).toBe(
            rule.blocksUndo ? PlayerUndoRestriction.OtherPlayersActions : undefined
        )
        expect(isPlayedAgain(actions, 1)).toBe(
            relation === ActionRelation.Stands || relation === ActionRelation.Beside
        )
        expect(redoStandsThrough(actions.slice(1), seenFrom(relation))).toBe(
            rule.redo === RedoRule.Stands
        )
    })

    it.each(cases)('ends Undo and Redo at a reveal or a called game for %j', ({ action }) => {
        for (const barred of [
            { ...action, revealsInfo: true },
            { ...action, type: CALL_GAME_ACTION_TYPE }
        ]) {
            const actions = history(barred)
            expect(playerUndoRestriction(actions, mine, 'a')).toBeDefined()
            expect(redoStandsThrough(actions.slice(1), mine)).toBe(false)
        }
    })
})

describe('isOtherPlayersGroupAction', () => {
    const other = user({ playerId: 'b', simultaneousGroupId: 'g' })

    it('holds for another player’s own action in the group of the target only', () => {
        expect(isOtherPlayersGroupAction(other, mine)).toBe(true)
        for (const action of [
            user(mine),
            { ...other, simultaneousGroupId: 'h' },
            { ...other, source: ActionSource.System },
            user({ playerId: 'b' })
        ]) {
            expect(isOtherPlayersGroupAction(action, mine)).toBe(false)
        }
    })

    it('never holds for a target outside every group', () => {
        expect(isOtherPlayersGroupAction(user({ playerId: 'b' }), { playerId: 'a' })).toBe(false)
    })
})
