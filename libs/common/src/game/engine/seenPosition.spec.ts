import { describe, expect, it } from 'vitest'
import { assertExists } from '../../util/assertions.js'
import { calculateActionChecksum } from '../../util/checksum.js'
import { ActionSource, type GameAction } from './gameAction.js'
import { continuesFrom, followsSameMove, seenPosition } from './seenPosition.js'

const action = (id: string, more: Partial<GameAction> = {}): GameAction => ({
    id,
    gameId: 'game',
    type: 'move',
    source: ActionSource.User,
    playerId: 'a',
    ...more
})
const indexed = (actions: GameAction[]) => actions.map((one, index) => ({ ...one, index }))
const after = (actions: GameAction[]) => ({
    actionCount: actions.length,
    actionChecksum: calculateActionChecksum(0, actions)
})
const seenOn = (actions: GameAction[], chosen: GameAction) =>
    seenPosition(after(actions), actions, chosen)

const round = { simultaneousGroupId: 'round' }
const system = { source: ActionSource.System, playerId: undefined }

describe('seenPosition', () => {
    it('is the whole history and its last move', () => {
        const history = indexed([
            action('1'),
            action('2'),
            action('3', system),
            action('4', { outOfTurn: true })
        ])
        expect(seenOn(history, action('5'))).toEqual({ ...after(history), afterMoveId: '2' })
    })

    it('is nothing for a declaration, unless it is sequenced', () => {
        const history = indexed([action('1')])
        const declaration = action('2', { outOfTurn: true })
        expect(seenOn(history, declaration)).toBeUndefined()
        expect(seenOn(history, { ...declaration, sequenced: true })).toEqual({
            ...after(history),
            afterMoveId: '1'
        })
    })

    it('looks past the Action’s own group', () => {
        const history = indexed([
            action('1', { simultaneousGroupId: 'earlier' }),
            action('2', { ...round, playerId: 'b' })
        ])
        expect(seenOn(history, action('3', round))?.afterMoveId).toBe('1')
        const onlyGroup = history.slice(1)
        expect(seenOn(onlyGroup, action('3', round))).toEqual(after(onlyGroup))
    })

    it('is nothing until the history has loaded as far as the move it follows', () => {
        const history = indexed([action('1'), action('2', { ...round, playerId: 'b' })])
        const chosen = action('3', round)
        expect(seenPosition(after(history), [], chosen)).toBeUndefined()
        expect(seenPosition(after(history), history.slice(1), chosen)).toBeUndefined()
        expect(seenPosition(after(history), history.slice(1), action('3'))).toEqual({
            ...after(history),
            afterMoveId: '2'
        })
    })
})

describe('continuesFrom', () => {
    const history = indexed([action('1'), action('2'), action('3')])

    it('holds while only what came later was added', () => {
        expect(continuesFrom(after(history), [], after(history))).toBe(true)
        const seen = after(history.slice(0, 1))
        expect(continuesFrom(seen, history.slice(1), after(history))).toBe(true)
    })

    it('fails once something under it was undone, whatever took its place', () => {
        const instead = indexed([action('1'), action('4'), action('3')])
        expect(continuesFrom(after(history), [], after(instead))).toBe(false)
        const seen = after(history.slice(0, 2))
        expect(continuesFrom(seen, instead.slice(2), after(instead))).toBe(false)
        expect(continuesFrom(after(history), [], after(history.slice(0, 2)))).toBe(false)
    })
})

describe('followsSameMove', () => {
    const declared = (id: string) => action(id, { outOfTurn: true, playerId: 'c' })
    const follows = (before: GameAction[], now: GameAction[], chosen: GameAction) => {
        const seen = seenOn(indexed(before), chosen)
        assertExists(seen, 'The Action names its position')
        return followsSameMove(seen, indexed(now), chosen)
    }

    it('holds across a replaced declaration', () => {
        const before = [action('1'), declared('d1'), action('2')]
        const now = [action('1'), action('2'), declared('d2')]
        expect(follows(before, now, action('3'))).toBe(true)
        expect(follows(before, now, action('3', round))).toBe(true)
    })

    it('fails once its move was undone or another followed', () => {
        const before = [action('1'), action('2')]
        expect(follows(before, [action('1')], action('3'))).toBe(false)
        expect(follows(before, [action('1'), action('4')], action('3', round))).toBe(false)
        expect(follows(before, [...before, action('4')], action('3'))).toBe(false)
    })

    it('fails once a turn an instruction played after it was undone', () => {
        const played = action('2', { ...system, playerId: 'b', instructedBy: 'pass@1' })
        const stopped = action('3', { ...system, playerId: 'b' })
        expect(follows([action('1'), played], [action('1'), stopped], action('4'))).toBe(false)
        const before = [declared('d1'), action('1'), played]
        const now = [action('1'), { ...played, id: '5' }, declared('d2')]
        expect(follows(before, now, action('4'))).toBe(true)
    })

    it('ignores what the others do within the group, not what came before it', () => {
        const opening = action('1')
        const other = action('2', { ...round, playerId: 'b' })
        const instead = action('4', { ...round, playerId: 'b' })
        expect(follows([opening, other], [opening, instead], action('3', round))).toBe(true)
        expect(follows([opening, other], [action('5'), other], action('3', round))).toBe(false)
        expect(follows([other], [instead], action('3', round))).toBe(true)
    })
})
