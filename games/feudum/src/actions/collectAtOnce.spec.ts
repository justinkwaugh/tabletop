import { latestPlayerUndoTarget, type GameAction } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import type { SpaceId } from '../data/board.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedFeudumGameState } from '../model/gameState.js'
import { placeLandscape, playToDawn } from '../testing/dawn.js'
import { typesOf } from '../testing/roundEnd.js'
import { answerOf } from '../testing/walk.js'
import { collectGroup, isCollectLandscapes } from './collectLandscapes.js'
import { nourishGroup } from './nourish.js'

/** R-4.12.3 Three serfs, each tending a landscape another seat rules. */
function dawnWithThreeSerfs() {
    const spaces: SpaceId[] = []
    const dawn = playToDawn(2, (state, [first, second, third]) => {
        spaces.push(placeLandscape(state, { rulerId: first, serfId: second }))
        spaces.push(placeLandscape(state, { rulerId: second, serfId: third, except: spaces }))
        spaces.push(placeLandscape(state, { rulerId: third, serfId: first, except: spaces }))
    })
    return { ...dawn, spaces }
}

function collect(state: HydratedFeudumGameState, grouped = true) {
    return {
        type: ActionType.CollectLandscapes,
        spaceIds: [],
        ...(grouped ? { simultaneousGroupId: collectGroup(state) } : {})
    }
}

function collectsIn(processed: readonly GameAction[]) {
    return processed.filter((action) => isCollectLandscapes(action))
}

describe('R-4.12.3, R-4.12-H1 every serf with a filled landscape is asked at once', () => {
    it('all are asked together, and none holds a turn of its own', () => {
        const { table, order } = dawnWithThreeSerfs()
        expect(table.state.machineState).toBe(MachineState.CollectingLandscapes)
        expect(table.state.activePlayerIds).toEqual(order)
        expect(table.hydrated().turnManager.currentTurn()).toBeUndefined()
        for (const seat of order) {
            expect(table.offered(seat)).toEqual([ActionType.CollectLandscapes])
        }
    })

    it('any may send first; each leaves the ask as it sends; the last moves the dawn on', () => {
        const { table, order } = dawnWithThreeSerfs()
        const [first, second, third] = order

        table.send(third, collect(table.hydrated()))
        expect(table.state.activePlayerIds).toEqual([first, second])
        expect(table.offered(third)).toEqual([])

        table.send(first, collect(table.hydrated()))
        expect(table.state.activePlayerIds).toEqual([second])

        const after = table.send(second, collect(table.hydrated()))
        expect(table.state.flow.landscapes).toBeUndefined()
        expect(typesOf(after)).toEqual([
            ActionType.CollectLandscapes,
            ActionType.ReplenishMap,
            ActionType.EndRound,
            ActionType.StartRound
        ])
    })

    it('one sent from a state another serf has since moved on is still taken', () => {
        const { table, order } = dawnWithThreeSerfs()
        const [first, second] = order
        const asked = table.hydrated()
        const stale = table.state.actionCount
        table.send(first, collect(asked))
        table.send(second, { ...collect(asked), index: stale })
        expect(table.state.flow.landscapes?.pending).toEqual([order[2]])
    })

    it('each Collect is recorded as its seat’s own turn, as it applies', () => {
        const { table, order } = dawnWithThreeSerfs()
        const [first, second, third] = order
        const from = table.hydrated().turnManager.series.length
        const index = table.state.actionCount
        table.send(second, collect(table.hydrated()))
        table.send(third, collect(table.hydrated()))
        table.send(first, collect(table.hydrated()))
        expect(table.hydrated().turnManager.series.slice(from, from + 3)).toEqual([
            { type: 'turn', playerId: second, start: index, end: index + 1 },
            { type: 'turn', playerId: third, start: index + 1, end: index + 2 },
            { type: 'turn', playerId: first, start: index + 2, end: index + 3 }
        ])
    })

    it('R-4.12-H1 short of a ruler’s markers, the serf whose collection applies first pays them', () => {
        const spaces: SpaceId[] = []
        const { table, order } = playToDawn(2, (state, [ruler, first, second]) => {
            for (const serfId of [first, second]) {
                spaces.push(
                    placeLandscape(state, {
                        rulerId: ruler,
                        serfId,
                        kind: 'archery-butt',
                        except: spaces
                    })
                )
            }
            state.supply.influence[ruler] = 1
        })
        const [, first, second] = order
        const [ofFirst, ofSecond] = spaces
        const [later] = table.send(second, {
            ...collect(table.hydrated()),
            spaceIds: [ofSecond]
        })
        const [earlier] = table.send(first, {
            ...collect(table.hydrated()),
            spaceIds: [ofFirst]
        })
        expect(collectsIn([later, earlier]).map((action) => action.metadata?.collections)).toEqual([
            [
                expect.objectContaining({
                    spaceId: ofSecond,
                    collected: expect.objectContaining({ rulerMarkers: 1 })
                })
            ],
            [
                expect.objectContaining({
                    spaceId: ofFirst,
                    collected: expect.objectContaining({ rulerMarkers: 0 })
                })
            ]
        ])
    })

    it('the walker answers with the collect group, as it answers nourishing', () => {
        const { table, order } = dawnWithThreeSerfs()
        expect(answerOf(table.hydrated(), order[1])).toMatchObject({
            type: ActionType.CollectLandscapes,
            simultaneousGroupId: collectGroup(table.hydrated())
        })
    })
})

describe('R-4.12.3 a game stored while one serf’s own turn was open', () => {
    /** The State the earlier engine stored: the first serf asked, in a turn of its own. */
    function storedMidCollect() {
        const dawn = dawnWithThreeSerfs()
        const [first] = dawn.order
        dawn.table.moveTo((state) => {
            state.turnManager.startTurn(first, state.actionCount)
            return MachineState.CollectingLandscapes
        })
        return dawn
    }

    it('asks only that serf until it sends; its turn ends as it did; then the rest at once', () => {
        const { table, order } = storedMidCollect()
        const [first, second, third] = order
        const open = table.hydrated().turnManager.currentTurn()
        expect(table.state.activePlayerIds).toEqual([first])
        expect(table.offered(second)).toEqual([])
        expect(table.refusal(second, collect(table.hydrated()))).toBe(
            "It isn't your turn to collect."
        )

        const index = table.state.actionCount
        table.send(first, collect(table.hydrated(), false))
        expect(table.hydrated().turnManager.series).toContainEqual({ ...open, end: index + 1 })
        expect(table.hydrated().turnManager.currentTurn()).toBeUndefined()
        expect(table.state.activePlayerIds).toEqual([second, third])

        table.send(third, collect(table.hydrated(), false))
        table.send(second, collect(table.hydrated(), false))
        expect(table.state.machineState).toBe(MachineState.SelectingHands)
    })
})

describe('R-X.2 Undo of a Collect behaves as Undo of a feeding', () => {
    it('the group lets a serf take back its Collect after another serf’s', () => {
        const { table, order } = dawnWithThreeSerfs()
        const [first, second] = order
        const [mine] = table.send(first, collect(table.hydrated()))
        table.send(second, collect(table.hydrated()))
        expect(latestPlayerUndoTarget(table.processed, first)?.index).toBe(mine.index)
        expect(latestPlayerUndoTarget(table.processed, second)).toMatchObject({
            simultaneousGroupId: collectGroup(table.hydrated())
        })
    })

    it('without the group, another serf’s Collect ends it, as for a feeding', () => {
        const { table, order } = dawnWithThreeSerfs()
        const [first, second] = order
        table.send(first, collect(table.hydrated(), false))
        table.send(second, collect(table.hydrated(), false))
        expect(latestPlayerUndoTarget(table.processed, first)).toBeUndefined()
    })

    it('the groups are kept apart by name', () => {
        const state = dawnWithThreeSerfs().table.hydrated()
        expect(collectGroup(state)).not.toBe(nourishGroup(state))
    })
})
