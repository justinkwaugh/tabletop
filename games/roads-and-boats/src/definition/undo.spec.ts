import {
    ActionSource,
    Prng,
    assertExists,
    isSameSimultaneousGroup,
    latestPlayerUndoTarget,
    type GameAction
} from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { BuildingType } from '../components/buildings.js'
import type { Ore } from '../components/mines.js'
import { TransporterKind as Kind } from '../components/transporters.js'
import { Phase } from '../model/phases.js'
import { Position } from '../testing/position.js'
import { Table, engine } from '../testing/table.js'
import { ActionType } from './actions.js'

// As the host does it: everything from the Action on goes, and what the others did in the same group
// is played again.
function undo(table: Table, playerId: string): GameAction {
    const target = latestPlayerUndoTarget(table.processed, playerId)
    assertExists(target, `${playerId} has something to undo`)
    const position = table.processed.indexOf(target)
    const undone = table.processed.splice(position)
    for (const action of undone.toReversed()) {
        table.state = engine.undoProcessedAction({ state: table.state, action })
    }
    const kept = undone.filter(
        (action) =>
            action.source === ActionSource.User &&
            action.playerId !== playerId &&
            isSameSimultaneousGroup(action, target)
    )
    for (const { index: _index, undoPatch: _patch, ...action } of kept) {
        const { game, state } = table
        const { updatedState, processedActions } = engine.executeCanonicalAction({
            game,
            state,
            action
        })
        table.state = updatedState
        table.processed.push(...processedActions)
    }
    return target
}

const step = (transporterId: string, place: string) => ({
    type: ActionType.Move,
    transporterId,
    path: [{ place }],
    geese: 0
})

describe('undo while others play', () => {
    it('keeps what the others did, and skips again what is skipped', () => {
        const position = new Position({ rows: [[0, 'p p p p p p']] })
        const { table } = position
        const [ann, ben] = [0, 5].map((q, seat) =>
            position.transporter(['ann', 'ben'][seat], Kind.Donkey, `${q},0/0`)
        )
        table.act('ann', step(ann, '1,0/0'))
        table.act('ann', { type: ActionType.EndPhase, phase: Phase.Movement })
        expect(table.player('ann').phase).toBe(Phase.Wonder)
        table.act('ben', step(ben, '4,0/0'))
        expect(undo(table, 'ann').type).toBe(ActionType.EndPhase)
        expect(table.player('ann').phase).toBe(Phase.Movement)
        expect(undo(table, 'ann').type).toBe(ActionType.Move)
        expect(position.find(ann).place).toBe('0,0/0')
        expect(position.find(ben).place).toBe('4,0/0')
    })
})

describe('undo past the start of a turn', () => {
    function afterTurn(seats: number, ore?: Ore) {
        const position = new Position({ rows: [[0, 'p p p']] }, seats)
        for (const playerId of ['ann', 'ben'].slice(0, seats)) {
            position.transporter(playerId, Kind.Donkey, '0,0/0')
        }
        if (ore) position.building(BuildingType.Mine, '2,0/0', { ore })
        const { table } = position
        while (table.state.turn === 1) {
            table.act(table.active, { type: ActionType.EndPhase, phase: Phase.Movement })
        }
        const last = table.processed.findLast(({ source }) => source === ActionSource.User)
        assertExists(last?.playerId, 'Somebody ended the turn')
        return { table, playerId: last.playerId }
    }

    it.each([
        ['without a mine', 2, undefined],
        ['with one kind of ore left', 2, { gold: 0, iron: 2 }],
        ['alone, where a mine gives what it holds most of', 1, { gold: 3, iron: 3 }]
    ])('goes back %s', (_, seats, ore) => {
        const { table, playerId } = afterTurn(seats, ore)
        const before = table.state.actionCount
        expect(undo(table, playerId).type).toBe(ActionType.EndPhase)
        expect(table.state.turn).toBe(1)
        expect(table.state.actionCount).toBeLessThan(before)
        expect(table.player(playerId).phase).toBe(Phase.Movement)
    })

    it('stops where a mine gave one of two ores', () => {
        const { table, playerId } = afterTurn(2, { gold: 1, iron: 1 })
        expect(latestPlayerUndoTarget(table.processed, playerId)).toBeUndefined()
    })
})

it('has only players’ own Actions in a group', () => {
    const table = new Table(3, 9, { map: 'random-small' })
    const random = new Prng({ seed: 9, invocations: 0 })
    for (let count = 0; count < 200; count++) table.playBot(random)
    const grouped = table.processed.filter(({ simultaneousGroupId }) => simultaneousGroupId)
    expect(grouped.length).toBeGreaterThan(100)
    expect(grouped.every(({ source }) => source === ActionSource.User)).toBe(true)
})

it('takes no group but the one of the moment', () => {
    const position = new Position({ rows: [[0, 'p p']] })
    const donkey = position.transporter('ann', Kind.Donkey, '0,0/0')
    const move = { ...step(donkey, '1,0/0'), simultaneousGroupId: 'made-up' }
    expect(() => position.table.act('ann', move)).toThrow()
    position.table.act('ann', step(donkey, '1,0/0'))
    expect(position.find(donkey).place).toBe('1,0/0')
})
