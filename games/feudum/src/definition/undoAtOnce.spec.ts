import {
    assertExists,
    GameEngine,
    isSameSimultaneousGroup,
    latestPlayerUndoTarget,
    type GameAction
} from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { nourishGroup } from '../actions/nourish.js'
import type { FeudumProjectedState } from '../model/gameState.js'
import { giveTile, tableInWindow } from '../testing/atWill.js'
import { answer, conquer, PawnOf, tableAtCombat } from '../testing/combat.js'
import { setPawns } from '../testing/guilds.js'
import { positionOf, ReversibleTable, submittedAgain } from '../testing/reversal.js'
import type { Table } from '../testing/table.js'
import { walkGame, type WalkStep } from '../testing/walk.js'
import { ActionType } from './actions.js'
import { FeudumRuntime } from './runtime.js'

const engine = new GameEngine(FeudumRuntime)
const walk = walkGame('00000000000000000000000000000011', 5)

const sentIn = ({ processed: [sent] }: WalkStep): GameAction => sent

/** Each time several seats answered at once: their answers, but the last, which lets play go on. */
function answersAtOnce(type: ActionType): readonly (readonly WalkStep[])[] {
    const groups: WalkStep[][] = []
    for (const step of walk.steps.filter((one) => sentIn(one).type === type)) {
        const group = groups.at(-1)
        if (group && isSameSimultaneousGroup(sentIn(group[0]), sentIn(step))) {
            group.push(step)
        } else {
            groups.push([step])
        }
    }
    return groups.map((group) => group.slice(0, -1)).filter(({ length }) => length > 1)
}

function answered(steps: readonly WalkStep[]): ReversibleTable {
    const { after } = steps[steps.length - 1]
    return new ReversibleTable({
        game: walk.game,
        state: after[after.length - 1],
        played: steps.flatMap(({ processed }) => [...processed])
    })
}

function reversible({ game, state, processed }: Table, since = 0): ReversibleTable {
    return new ReversibleTable({ game, state, played: processed.slice(since) })
}

/**
 * R-4.12.3 Each serf's Collect is its own turn, so the turns the answers took stand in the order
 * they came.
 */
function withAnswersSorted(state: FeudumProjectedState, { index: from }: GameAction): unknown {
    assertExists(from, 'An Action in the history has an index')
    const { series } = state.turnManager
    const answers = series.filter(({ start }) => start >= from)
    return [
        answers.map(({ start, end }) => ({ start, end })),
        answers.map(({ playerId }) => playerId).toSorted(),
        positionOf({
            ...state,
            turnManager: {
                ...state.turnManager,
                series: series.filter(({ start }) => start < from)
            }
        })
    ]
}

const AnsweredAtOnce = [
    { rule: 'R-4.10-H4', what: 'a feeding', type: ActionType.Nourish },
    { rule: 'R-4.12.3', what: 'a Collect', type: ActionType.CollectLandscapes }
]

describe('R-X.2 Undo where every seat asked answers at once', () => {
    it.each(AnsweredAtOnce)(
        '$rule $what taken back is asked for again, and what the others sent since stands',
        ({ type }) => {
            const groups = answersAtOnce(type)
            expect(groups.length).toBeGreaterThan(0)
            for (const steps of groups) {
                const table = answered(steps)
                const asked = table.state.activePlayerIds
                const mine = sentIn(steps[0])
                const { playerId } = mine
                assertExists(playerId, 'A seat sent it')
                expect(table.undoTarget(playerId)?.id).toBe(mine.id)

                table.undo(mine)

                expect(table.played.map(({ id }) => id)).toEqual(
                    steps.slice(1).map((step) => sentIn(step).id)
                )
                expect(table.state.activePlayerIds.toSorted()).toEqual(
                    [...asked, playerId].toSorted()
                )
                expect(
                    engine.getValidActionTypesForPlayer(walk.game, table.state, playerId)
                ).toContain(type)
            }
        }
    )

    it('R-3.1-H1 a hand once chosen stands, whoever has yet to choose', () => {
        const hands = walk.steps.map(sentIn).filter(({ type }) => type === ActionType.FinaliseHand)
        expect(hands.length).toBeGreaterThan(0)
        for (const hand of hands) {
            assertExists(hand.playerId, 'R-3.1 A hand is a seat’s own')
            expect(latestPlayerUndoTarget([hand], hand.playerId)).toBeUndefined()
        }
    })

    it('R-3.13.1 an attack taken back asks nobody, asks again when redone, and stands once answered', () => {
        const combat = tableAtCombat()
        const { table, attackerId, defenderId } = combat
        const since = table.processed.length
        conquer(combat, PawnOf(defenderId))
        const asking = reversible(table, since)
        const asked = positionOf(asking.state)
        const target = asking.undoTarget(attackerId)
        assertExists(target, 'R-3.14-H1 Being asked reveals nothing')
        asking.undo(target)
        expect(asking.state.activePlayerIds).toEqual([attackerId])
        asking.redo(attackerId)
        expect(positionOf(asking.state)).toEqual(asked)

        answer(combat)
        const answers = reversible(table, since)
        expect(answers.undoTarget(attackerId)).toBeUndefined()
        expect(answers.undoTarget(defenderId)).toBeUndefined()
    })
})

describe('Redo where every seat asked answers at once', () => {
    it.each(AnsweredAtOnce)(
        '$rule $what comes back beside the others’, also when one of them answers in between',
        ({ type }) => {
            const groups = answersAtOnce(type)
            expect(groups.length).toBeGreaterThan(0)
            for (const steps of groups) {
                const mine = sentIn(steps[0])
                const { playerId } = mine
                assertExists(playerId, 'A seat sent it')
                const now = answered(steps)
                const late = steps[steps.length - 1]
                const table = answered(steps.slice(0, -1))

                table.undo(mine)
                table.submit(submittedAgain(sentIn(late)))
                table.redo(playerId)

                expect(withAnswersSorted(table.state, mine)).toEqual(
                    withAnswersSorted(now.state, mine)
                )
                expect(table.listsOf(playerId)).toBeUndefined()
            }
        }
    )

    it('R-4.4-H1 ends at another seat’s tile, which belongs to no answer', () => {
        const { table, playerId } = tableInWindow('nourishing', (state, seat) => {
            for (const one of state.turnManager.turnOrder) {
                setPawns(state, one, ['farmer'])
                if (one !== seat) {
                    giveTile(state, one)
                }
            }
        })
        const other = table.order.find((seat) => seat !== playerId)
        assertExists(other, 'The table seats another player')
        const since = table.processed.length
        table.send(playerId, {
            type: ActionType.Nourish,
            wineFed: [],
            unfed: [],
            simultaneousGroupId: nourishGroup(table.hydrated())
        })
        const afterwards = reversible(table, since)
        const target = afterwards.undoTarget(playerId)
        assertExists(target, 'R-4.10-H4 A feeding reveals nothing')
        afterwards.undo(target)
        expect(afterwards.listsOf(playerId)?.redo).toBeDefined()

        afterwards.send({
            id: 'tile',
            type: ActionType.SpendRegionTile,
            playerId: other,
            tileId: table.seat(other).regionTiles[0],
            good: 'iron'
        })

        expect(afterwards.listsOf(playerId)).toBeUndefined()
    })
})
