import { describe, expect, it } from 'vitest'
import { assert, Visibility } from '@tabletop/common'
import { CannesGameStateValidator } from '../model/gameState.js'
import { chooseMove } from '../testing/bot.js'
import { playOn, randomFrom } from '../testing/playthrough.js'
import { engine, Table } from '../testing/table.js'
import { CannesActionSchemas } from './apiActions.js'
import { ActionType } from './actions.js'
import { CannesRuntime } from './runtime.js'
import { MachineState } from './states.js'

const ann = { kind: 'player', playerId: 'ann' } as const
const bob = { kind: 'player', playerId: 'bob' } as const
const spectator = { kind: 'spectator' } as const

function projected(table: Table, perspective: Visibility.Perspective) {
    assert(CannesGameStateValidator.Check(table.state), 'Expected the complete state')
    return CannesRuntime.visibility.state.project(table.state, perspective)
}

const start = () => new Table(['ann', 'bob'], { startingPositions: { playerIds: ['ann', 'bob'] } })

describe('hidden tiles', () => {
    it('registers every action type for projection', () => {
        expect(Object.keys(CannesActionSchemas).toSorted()).toEqual(
            Object.values(ActionType).toSorted()
        )
    })

    it('shows a drawn hand to its owner only, and the piles to nobody', () => {
        const table = start()
        expect(projected(table, ann).players[0].hand).toHaveLength(3)
        for (const perspective of [bob, spectator]) {
            const view = projected(table, perspective)
            expect(view.players[0].hand).toBeUndefined()
            expect(view.players[0].handCount).toBe(3)
        }
        const view = projected(table, ann)
        expect(view.drawPile.items).toEqual([])
        expect(view.drawPile.remaining).toBe(31)
    })

    it('gives every perspective a state the rules can read', () => {
        const table = playOn(start(), 1, ({ actions }) => actions.length > 30)
        for (const perspective of [ann, bob, spectator]) {
            const view = projected(table, perspective)
            expect(CannesRuntime.hydrator.hydrateState(view).dehydrate()).toEqual(view)
        }
    })

    it('hides what a player gave back', () => {
        const table = start()
        const unused = new Set(table.state.players[0].hand)
        playOn(table, 1, ({ actor }) => actor === 'bob')
        for (const { tileId } of table.state.tiles) unused.delete(tileId)
        const seen = JSON.stringify([projected(table, bob).discardPile, projected(table, bob).turn])
        for (const tileId of unused) expect(seen).not.toContain(tileId)
    })

    it('lets a player act on what they can see themselves', () => {
        const table = start()
        const random = randomFrom(4)
        for (let step = 0; step < 60 && !table.state.result; step++) {
            const perspective = table.actor === 'ann' ? ann : bob
            const { type, fields } = chooseMove(table.hydrated, random)
            const action = {
                id: `mine-${step}`,
                gameId: table.game.id,
                source: 'user',
                playerId: table.actor,
                type,
                ...fields
            }
            const view = projected(table, perspective)
            const allowed = engine.getValidActionTypesForPlayer(table.game, view, table.actor, {
                perspective
            })
            expect(allowed).toContain(type)
            // Shuffling the discarded tiles needs what nobody can see, and so does the next hand.
            const own = type !== ActionType.EndTurn && type !== ActionType.LayTile
            if (own) {
                const { updatedState } = engine.executeAction({
                    game: table.game,
                    state: view,
                    action: Object.assign(action, { source: table.actions[0].source }),
                    perspective
                })
                table.act(type, fields)
                expect(updatedState.players).toEqual(projected(table, perspective).players)
            } else {
                table.act(type, fields)
            }
        }
        expect(table.state.machineState).not.toBe(MachineState.EndOfGame)
    })
})
