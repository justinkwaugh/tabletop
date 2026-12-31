import { describe, expect, it } from 'vitest'
import { ActionSource } from './gameAction.js'
import { CALL_GAME_ACTION_TYPE } from './callGame.js'
import {
    canOutliveUndo,
    isOtherPlayersGroupAction,
    isPlayedAgain,
    isUndoTargetAt,
    latestPlayerUndoTarget,
    playerUndoReach,
    playerUndoRestriction,
    PlayerUndoRestriction,
    startsInstructedTurn,
    startsUndoableMove
} from './playerUndo.js'

type TestAction = {
    type?: string
    playerId?: string
    source?: ActionSource
    revealsInfo?: boolean
    simultaneousGroupId?: string
    outOfTurn?: true
    instructedBy?: string
}

function history(...actions: TestAction[]) {
    return actions.map((action, index) => ({
        index,
        type: action.type ?? 'move',
        source: action.source ?? ActionSource.User,
        ...action
    }))
}

const system = { source: ActionSource.System }
const call = { ...system, type: CALL_GAME_ACTION_TYPE }
const instructed = (playerId: string, instructedBy = 'stock') => ({
    ...system,
    playerId,
    instructedBy
})

describe('playerUndoReach', () => {
    it('reaches the earliest of the player’s own actions', () => {
        expect(playerUndoReach(history({ playerId: 'a' }, system, { playerId: 'a' }), 'a')).toBe(0)
    })

    it('stops at another player’s action', () => {
        const actions = history({ playerId: 'a' }, { playerId: 'b' }, { playerId: 'a' }, system)
        expect(playerUndoReach(actions, 'a')).toBe(2)
    })

    it('stops at an action that reveals information', () => {
        const actions = history(
            { playerId: 'a' },
            { playerId: 'a', revealsInfo: true },
            {
                playerId: 'a'
            }
        )
        expect(playerUndoReach(actions, 'a')).toBe(2)
    })

    it('has no reach when the latest action is another player’s', () => {
        expect(playerUndoReach(history({ playerId: 'a' }, { playerId: 'b' }), 'a')).toBeUndefined()
    })

    it('passes other players’ actions in the target’s simultaneous group', () => {
        const actions = history(
            { playerId: 'c' },
            { playerId: 'a', simultaneousGroupId: 'g' },
            { playerId: 'b', simultaneousGroupId: 'g' }
        )
        expect(playerUndoReach(actions, 'a')).toBe(1)
    })

    it('passes other players’ out-of-turn declarations', () => {
        const actions = history({ playerId: 'a' }, { playerId: 'b', outOfTurn: true })
        expect(playerUndoReach(actions, 'a')).toBe(0)
    })

    it('stops at another player’s declaration that acted at once', () => {
        const actions = history({ playerId: 'a' }, { playerId: 'b', outOfTurn: true }, system)
        expect(playerUndoReach(actions, 'a')).toBeUndefined()
    })
})

describe('isOtherPlayersGroupAction', () => {
    const [target, own, other, outside, cascaded, ungrouped] = history(
        { playerId: 'a', simultaneousGroupId: 'g' },
        { playerId: 'a', simultaneousGroupId: 'g' },
        { playerId: 'b', simultaneousGroupId: 'g' },
        { playerId: 'b', simultaneousGroupId: 'h' },
        { ...system, playerId: 'b', simultaneousGroupId: 'g' },
        { playerId: 'b' }
    )

    it('holds for another player’s own action in the group of the target only', () => {
        expect(isOtherPlayersGroupAction(other, target)).toBe(true)
        for (const action of [own, outside, cascaded, ungrouped]) {
            expect(isOtherPlayersGroupAction(action, target)).toBe(false)
        }
    })

    it('never holds for a target outside every group', () => {
        expect(isOtherPlayersGroupAction(ungrouped, { playerId: 'a' })).toBe(false)
    })
})

describe('latestPlayerUndoTarget', () => {
    it('skips the player’s declaration that only stands', () => {
        const actions = history({ playerId: 'a' }, { playerId: 'a', outOfTurn: true })
        expect(latestPlayerUndoTarget(actions, 'a')).toBe(actions[0])
    })

    it('targets the player’s declaration that acted at once', () => {
        const actions = history({ playerId: 'a' }, { playerId: 'a', outOfTurn: true }, system)
        expect(latestPlayerUndoTarget(actions, 'a')).toBe(actions[1])
    })
})

describe('playerUndoRestriction', () => {
    it('allows a range of the player’s own actions', () => {
        const actions = history({ playerId: 'a' }, system, { playerId: 'a' })
        expect(playerUndoRestriction(actions, actions[0], 'a')).toBeUndefined()
    })

    it('names a reveal in the range', () => {
        const actions = history({ playerId: 'a' }, { ...system, revealsInfo: true })
        expect(playerUndoRestriction(actions, actions[0], 'a')).toBe(
            PlayerUndoRestriction.RevealsInformation
        )
    })

    it('names another player’s action in the range', () => {
        const actions = history({ playerId: 'a' }, { playerId: 'b' })
        expect(playerUndoRestriction(actions, actions[0], 'a')).toBe(
            PlayerUndoRestriction.OtherPlayersActions
        )
    })

    it('names a call that ended the game', () => {
        const actions = history({ playerId: 'a' }, call)
        expect(playerUndoRestriction(actions, actions[0], 'a')).toBe(
            PlayerUndoRestriction.CalledGame
        )
    })
})

describe('latestPlayerUndoTarget', () => {
    it('is the player’s latest action when nothing after it blocks Undo', () => {
        const actions = history({ playerId: 'a' }, { playerId: 'a' }, system)
        expect(latestPlayerUndoTarget(actions, 'a')?.index).toBe(1)
    })

    it('is nothing when another player acted after it', () => {
        expect(latestPlayerUndoTarget(history({ playerId: 'a' }, { playerId: 'b' }), 'a')).toBe(
            undefined
        )
    })
})

describe('Undo of Instructed Actions', () => {
    it('targets the turn an instruction played for the player in another player’s cascade', () => {
        const actions = history({ playerId: 'a' }, system, instructed('b'))
        expect(latestPlayerUndoTarget(actions, 'b')).toBe(actions[2])
    })

    it('lets each player whose instruction played undo their own turn', () => {
        const actions = history({ playerId: 'a' }, instructed('b'), instructed('c'))
        expect(latestPlayerUndoTarget(actions, 'b')).toBe(actions[1])
        expect(latestPlayerUndoTarget(actions, 'c')).toBe(actions[2])
        expect(latestPlayerUndoTarget(actions, 'a')).toBe(actions[0])
    })

    it('is blocked by another player’s choice after it', () => {
        const actions = history({ playerId: 'a' }, instructed('b'), { playerId: 'c' })
        expect(latestPlayerUndoTarget(actions, 'b')).toBeUndefined()
    })

    it('starts at the first Instructed Action of the turn', () => {
        const actions = history(
            { playerId: 'a' },
            instructed('b', 'run:x'),
            system,
            instructed('b', 'run:x')
        )
        expect(latestPlayerUndoTarget(actions, 'b')).toBe(actions[1])
    })

    it('separates turns played by the player’s different instructions', () => {
        const actions = history(
            { playerId: 'a' },
            instructed('b', 'run:x'),
            system,
            instructed('b', 'run:y')
        )
        expect(latestPlayerUndoTarget(actions, 'b')).toBe(actions[3])
    })

    it('targets the player’s declaration whose cascade played the turn', () => {
        const actions = history(
            { playerId: 'a' },
            { playerId: 'b', outOfTurn: true },
            system,
            instructed('b')
        )
        expect(latestPlayerUndoTarget(actions, 'b')).toBe(actions[1])
    })

    it('reaches past the instructed turn to the player’s earlier choices', () => {
        const actions = history({ playerId: 'b' }, system, instructed('b'))
        expect(playerUndoReach(actions, 'b')).toBe(0)
    })

    it('separates turns of one instruction that another player’s System Action came between', () => {
        const actions = history(
            { playerId: 'a' },
            instructed('b', 'stock@1'),
            { ...system, playerId: 'a' },
            instructed('b', 'stock@3')
        )
        expect(latestPlayerUndoTarget(actions, 'b')).toBe(actions[3])
    })

    it('is a target only where an instructed turn starts', () => {
        const actions = history(
            { playerId: 'a' },
            instructed('b', 'run:x'),
            system,
            instructed('b', 'run:x'),
            { playerId: 'b', outOfTurn: true },
            system,
            instructed('b', 'run:y')
        )
        expect([0, 1, 2, 3, 4, 5, 6].map((position) => isUndoTargetAt(actions, position))).toEqual([
            true,
            true,
            false,
            false,
            true,
            false,
            false
        ])
    })

    it('targets the player’s own move that interrupted the turn, never the part after it', () => {
        const actions = history(
            { playerId: 'a' },
            instructed('b', 'run:x'),
            instructed('b', 'run:x'),
            { playerId: 'b' },
            instructed('b', 'run:x')
        )
        expect(latestPlayerUndoTarget(actions, 'b')).toBe(actions[3])
        expect(actions.filter((_, position) => isUndoTargetAt(actions, position))).toEqual([
            actions[0],
            actions[1],
            actions[3]
        ])
    })

    it.each([
        ['another player’s standing declaration', { playerId: 'c', outOfTurn: true as const }, 3],
        ['another player’s move', { playerId: 'c' }, 4]
    ])('takes up the turn again across %s', (_, between, target) => {
        const actions = history(
            { playerId: 'a' },
            instructed('b', 'run:x'),
            between,
            { playerId: 'b' },
            instructed('b', 'run:x')
        )
        expect(latestPlayerUndoTarget(actions, 'b')).toBe(actions[target])
        expect(isUndoTargetAt(actions, 4)).toBe(target === 4)
    })

    it('keeps a turn apart from the player’s own move that brought it', () => {
        const actions = history({ playerId: 'a' }, { playerId: 'b' }, instructed('b', 'run:x'))
        expect(latestPlayerUndoTarget(actions, 'b')).toBe(actions[2])
    })

    it('starts an instructed turn at its first action or the declaration whose cascade played it', () => {
        const actions = history(
            { playerId: 'a' },
            system,
            instructed('b', 'run:x'),
            system,
            instructed('b', 'run:x'),
            instructed('c'),
            { playerId: 'd', outOfTurn: true },
            system,
            instructed('d'),
            { playerId: 'a' }
        )
        const startsFor = (playerId: string) =>
            actions.filter((_, position) => startsInstructedTurn(actions, position, playerId))
        expect(startsFor('b')).toEqual([actions[2]])
        expect(startsFor('c')).toEqual([actions[5]])
        expect(startsFor('d')).toEqual([actions[6]])
        expect(startsFor('a')).toEqual([])
    })

    it('finds where each of a player’s own moves starts, and nobody else’s', () => {
        const actions = history(
            { playerId: 'a' },
            system,
            { playerId: 'b' },
            { playerId: 'b' },
            instructed('c'),
            { playerId: 'a' }
        )
        const startsFor = (playerId: string) =>
            actions.filter((_, position) => startsUndoableMove(actions, position, playerId))
        expect(startsFor('a')).toEqual([actions[0], actions[5]])
        expect(startsFor('b')).toEqual([actions[2], actions[3]])
        expect(startsFor('c')).toEqual([actions[4]])
    })

    it('never starts a move at a declaration that only stands', () => {
        const actions = history(
            { playerId: 'a' },
            { playerId: 'b', outOfTurn: true },
            { playerId: 'a' },
            { playerId: 'b' }
        )
        expect(actions.filter((_, position) => startsUndoableMove(actions, position, 'b'))).toEqual(
            [actions[3]]
        )
    })
})

describe('canOutliveUndo', () => {
    it('is for the Player’s own later Actions, not for the target or the cascade', () => {
        const actions = history({ playerId: 'a' }, system, { playerId: 'b' }, { playerId: 'a' })
        const [target, ...later] = actions.map((action) => ({ ...action, id: `${action.index}` }))
        expect(later.map((action) => canOutliveUndo(action, target))).toEqual([false, false, true])
        expect(canOutliveUndo(target, target)).toBe(false)
    })
})

describe('isPlayedAgain', () => {
    const group = { simultaneousGroupId: 'round' }
    const again = (kept: string[], ...actions: TestAction[]) => {
        const undone = history(...actions).map((action) => ({ ...action, id: `a${action.index}` }))
        return undone.flatMap(({ id }, position) =>
            isPlayedAgain(undone, position, new Set(kept)) ? [id] : []
        )
    }
    const [mine, theirs] = [
        { playerId: 'a', ...group },
        { playerId: 'b', ...group }
    ]

    it('plays the others of the group again, and of the player’s own what is kept', () => {
        expect(again([], mine, theirs, mine)).toEqual(['a1'])
        expect(again(['a2'], mine, theirs, mine)).toEqual(['a1', 'a2'])
    })

    it('plays nobody again once information was revealed, but for standing declarations', () => {
        const reveal = { playerId: 'c', revealsInfo: true }
        const declaration = { playerId: 'b', outOfTurn: true } as const
        expect(again([], mine, theirs, reveal, theirs, declaration)).toEqual(['a4'])
    })
})
