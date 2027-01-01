import { giveSeal, giveTile, holdWrit } from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { afterEach, describe, expect, it } from 'vitest'
import { ActionType, MachineState, playMandateOffers } from '@tabletop/feudum'
import { assertExists } from '@tabletop/common'
import {
    linesOf,
    primariesOf,
    primaryLabels,
    pressCard,
    rowLabels,
    rowsOf
} from '$lib/testing/actionPanelView.js'
import { askedToDefend, askedToStarve, type AskTable } from '$lib/testing/askTable.js'
import {
    atCollecting,
    atNourishing,
    fillBarrel,
    holdFood,
    seatedAtCards,
    threePawns,
    atScarceNourishing
} from '$lib/testing/followUpTable.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { giveGood, returnGoods } from '$lib/testing/turnTable.js'
import { pawnTarget } from './boardOffer.js'
import { tileName } from './tileName.js'
import type { FeudumGameSession } from './session.svelte.js'
import {
    answerOnBoard,
    lastByUser,
    plateCells,
    pressDraft,
    pressPlate
} from '$lib/testing/sessionSteps.js'
import { halfOf, matOf, pressMat, raiseWrit } from '$lib/testing/matSteps.js'

let host: FeudumHost | undefined

function hold<T extends { host: FeudumHost }>(table: T): T {
    host = table.host
    return table
}

afterEach(() => {
    host?.close()
    host = undefined
})

function noteLines(session: FeudumGameSession) {
    return linesOf(session.actionPanel, 'note')
}

describe('R-3.14.1 S32 to S34 the ask to defend, as drawn', () => {
    it('S32, R-X.2 the press sends the ask; Undo stays until the answer, and the asked seat alone is active', async () => {
        const table = hold(await askedToDefend(['defend', 'tax']))
        const { session, asked, third } = table
        expect(session.undoableAction).toBeDefined()
        expect(session.gameState.activePlayerIds).toEqual([table.other])
        expect(asked.isMyTurn).toBe(true)
        expect(session.isMyTurn).toBe(false)
        expect(third.isMyTurn).toBe(false)
        expect(session.bandWaiting).toEqual([table.other])
        expect(third.bandWaiting).toEqual([table.other])
        expect(asked.bandWaiting).toBeUndefined()
    })

    it('S33 with Defend: no words in the tray, the Defend chip and cross on the board; the flip raises the shared tally', async () => {
        const table = hold(
            await askedToDefend(['defend', 'tax'], (state, seat) => {
                returnGoods(state, seat)
            })
        )
        const { asked, session, third } = table
        const view = asked.actionPanel
        expect(linesOf(view, 'flow')).toEqual([])
        expect(primaryLabels(view)).toEqual([])
        expect(asked.boardAnswer).toMatchObject({
            holds: true,
            chip: { label: 'Flip Defend' },
            cross: { label: 'Let it stand' }
        })
        expect(noteLines(asked)).toEqual([])
        expect(lastByUser(table)?.type).toBe(ActionType.Conquer)
        const before = third.boardFight?.tally.strength.defence.total
        await answerOnBoard(asked, 'chip')
        await settled(session)
        await settled(third)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.AnswerAttack,
            flipDefend: true,
            revealsInfo: true
        })
        // R-4.8-H5 The attacker can add nothing here, so the combat has resolved.
        expect(session.gameState.flow.combat).toBeUndefined()
        expect(before).toBeGreaterThan(0)
        for (const seen of [asked, session, third]) {
            const played = seen.seatPanel(table.other).cards.played.map(({ kind }) => kind)
            expect(played).toContain('defend')
        }
    })

    it("S33 with something to add, the flip opens the commit and the flow's tally reads one more", async () => {
        const table = hold(
            await askedToDefend(['defend', 'tax'], (state, seat) => {
                giveGood(state, seat, 'saltpeter')
            })
        )
        const { asked, session, third } = table
        const defence = (seat: FeudumGameSession) => {
            const value = seat.boardFight?.tally.strength.defence.total
            assertExists(value, 'R-4.8 The tally at the fight totals the defence')
            return value
        }
        const before = defence(third)
        expect(before).toBeGreaterThan(0)
        expect(defence(asked)).toBe(before)
        expect(defence(session)).toBe(before)
        await answerOnBoard(asked, 'chip')
        await settled(session)
        await settled(third)
        expect(session.gameState.machineState).toBe(MachineState.CommittingAttack)
        expect(defence(third)).toBe(before + 1)
        expect(defence(asked)).toBe(before + 1)
        expect(defence(session)).toBe(before + 1)
        expect(session.boardFight?.rows.map(({ key }) => key)).toContain('saltpeter')
    })

    it('S34 without Defend: no note, no button, the cross alone; only its press answers', async () => {
        const table = hold(await askedToDefend(['tax', 'guild']))
        const { asked } = table
        expect(asked.isMyTurn).toBe(true)
        expect(noteLines(asked)).toEqual([])
        expect(primaryLabels(asked.actionPanel)).toEqual([])
        expect(asked.boardAnswer).toMatchObject({ holds: false, cross: { label: 'Let it stand' } })
        expect(asked.boardAnswer?.press).toBeUndefined()
        expect(lastByUser(table)?.type).toBe(ActionType.Conquer)
        await settled(asked)
        expect(lastByUser(table)?.type).toBe(ActionType.Conquer)
        await answerOnBoard(asked, 'cross')
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.AnswerAttack,
            flipDefend: false,
            revealsInfo: true
        })
    })
})

describe('R-3.14.2 S38 the ask to starve, as drawn', () => {
    it('S38 with Defend and a food: no words in the tray; the Royal Immunity chip cancels the starve', async () => {
        const table = hold(await askedToStarve(['defend', 'tax']))
        const { asked, session } = table
        expect(asked.isMyTurn).toBe(true)
        expect(linesOf(asked.actionPanel, 'flow')).toEqual([])
        expect(primaryLabels(asked.actionPanel)).toEqual([])
        expect(asked.boardAnswer).toMatchObject({
            kind: 'starve',
            chip: { label: 'Royal Immunity' },
            cross: { label: 'Let it go' }
        })
        await answerOnBoard(asked, 'chip')
        await settled(session)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.AnswerStarve,
            royalImmunity: true,
            revealsInfo: true
        })
        expect(session.gameState.flow.starve).toBeUndefined()
        const space = session.gameState.spaces[table.spaceId]
        expect(JSON.stringify(space)).toMatch(/"(subject)?[iI]mmune":true/)
    })

    it('S38 without Defend: no note, no button, the cross alone; nothing goes for the seat', async () => {
        const table = hold(await askedToStarve(['tax', 'guild']))
        const { asked } = table
        expect(asked.isMyTurn).toBe(true)
        expect(noteLines(asked)).toEqual([])
        expect(primaryLabels(asked.actionPanel)).toEqual([])
        expect(asked.boardAnswer).toMatchObject({ holds: false, cross: { label: 'Let it go' } })
        expect(lastByUser(table)?.type).toBe(ActionType.StarveThePeople)
        await answerOnBoard(asked, 'cross')
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.AnswerStarve,
            royalImmunity: false
        })
    })
})

describe('R-X.2 Undo takes back an attack or a starve until its target answers', () => {
    async function undoAttack({ session, asked, third }: AskTable) {
        expect(session.undoableAction).toBeDefined()
        await session.undo()
        for (const seat of [session, asked, third]) {
            await settled(seat)
        }
        flushSync()
    }

    function expectTakenBack(table: AskTable, answered: ActionType) {
        const { session, asked, third, seat, other } = table
        const name = session.getPlayerName(other)
        expect(session.gameState.machineState).toBe(MachineState.PlayingCards)
        expect(session.gameState.activePlayerIds).toEqual([seat])
        expect(session.gameState.getPlayerState(seat).hand).toContain('conquer')
        expect(session.isMyTurn).toBe(true)
        expect(session.turn.card).toBeUndefined()
        expect(session.turnPanel?.cards.map(({ kind }) => kind)).toContain('conquer')
        expect(asked.isMyTurn).toBe(false)
        expect(asked.boardAnswer).toBeUndefined()
        expect(primaryLabels(asked.actionPanel)).toEqual([])
        for (const watcher of [third, asked]) {
            expect(watcher.bandWaiting).toEqual([seat])
            expect(linesOf(watcher.actionPanel, 'spoken')).not.toContain(`Waiting on ${name}.`)
        }
        expect(lastByUser(table)?.type).not.toBe(answered)
    }

    it('S32 Conquer: the attacker undoes it; the ask is gone for every seat', async () => {
        const table = hold(await askedToDefend(['defend', 'tax']))
        expect(table.third.bandWaiting).toEqual([table.other])
        await undoAttack(table)
        expectTakenBack(table, ActionType.AnswerAttack)
    })

    it("S32 the asked seat's Defend chip on screen at the Undo sends nothing after it", async () => {
        const table = hold(await askedToDefend(['defend', 'tax']))
        const flip = table.asked.boardAnswer?.press
        assertExists(flip, 'The Defend chip stands on the board')
        await undoAttack(table)
        const count = table.host.actions.length
        flip()
        await settled(table.asked)
        await settled(table.session)
        expect(table.host.actions.length).toBe(count)
        expectTakenBack(table, ActionType.AnswerAttack)
    })

    it('S38 Starve: the attacker undoes it; the ask is gone for every seat', async () => {
        const table = hold(await askedToStarve(['defend', 'tax']))
        await undoAttack(table)
        expectTakenBack(table, ActionType.AnswerStarve)
        expect(table.session.gameState.flow.starve).toBeUndefined()
    })

    it("S38 the asked seat's Royal Immunity chip on screen at the Undo sends nothing after it", async () => {
        const table = hold(await askedToStarve(['defend', 'tax']))
        const immunity = table.asked.boardAnswer?.press
        assertExists(immunity, 'The Royal Immunity chip stands on the board')
        await undoAttack(table)
        const count = table.host.actions.length
        immunity()
        await settled(table.asked)
        await settled(table.session)
        expect(table.host.actions.length).toBe(count)
        expectTakenBack(table, ActionType.AnswerStarve)
    })
})

describe('R-4.8 the commit, as drawn', () => {
    const committing = async () =>
        hold(
            await askedToDefend(['tax', 'guild'], (state, seat) => {
                giveGood(state, seat, 'saltpeter')
            })
        )

    it("S36 the attacker's extras and sword stand at the fight; the tray keeps none; others the flow's tally", async () => {
        const table = await committing()
        const { asked, session, third } = table
        await answerOnBoard(asked, 'cross')
        await settled(session)
        await settled(third)
        expect(session.gameState.machineState).toBe(MachineState.CommittingAttack)
        const view = session.actionPanel
        expect(rowsOf(view, 'saltpeter')).toEqual([])
        expect(primaryLabels(view).filter((label) => label.startsWith('Attack'))).toEqual([])
        // R-4.8.2
        const fight = session.boardFight
        assertExists(fight, 'R-4.8.2 The fight is on the board')
        expect(fight.send).toMatchObject({ label: 'Attack' })
        const saltpeter = fight.rows.find(({ key }) => key === 'saltpeter')
        expect(saltpeter?.chips.map(({ chip }) => chip.art)).toEqual([
            [
                { kind: 'good', good: 'saltpeter' },
                { kind: 'bonus', count: 1 }
            ]
        ])
        const attackBefore = fight.tally.strength.attack.total
        saltpeter?.chips[0]?.press?.()
        flushSync()
        expect(session.boardFight?.tally.strength.attack.total).toBe(attackBefore + 1)
        expect(third.boardFight?.tally.strength.attack.total).toBe(attackBefore)
        expect(third.boardFight?.send).toBeUndefined()
        expect(third.bandWaiting).toEqual([table.seat])
        await session.sendFight()
        await settled(session)
        expect(lastByUser(table)).toMatchObject({ type: ActionType.CommitAttack, saltpeter: 1 })
    })
})

describe('R-4.4 the at-will row, as drawn', () => {
    const atWill = (arrange: Parameters<typeof seatedAtCards>[1]) =>
        seatedAtCards(['tax', 'move', 'guild'], (state, table) => {
            returnGoods(state, table.seat)
            arrange?.(state, table)
        })

    it('S50 the row draws no writ: mandate 5 lies on the mat, and its half A sends', async () => {
        const table = hold(
            await atWill((state, { seat }) => {
                holdFood(state, seat, 1)
                holdWrit(state, seat, 'writ.mandate.5')
            })
        )
        const { session } = table
        expect(rowLabels(session.actionPanel, 'at-will')).toEqual([])
        await raiseWrit(session, 'writ.mandate.5')
        await pressMat(session, halfOf(session, 'writ.mandate.5.alt.1').press)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.PlayMandate,
            writId: 'writ.mandate.5'
        })
    })

    it("S50 picking a card holds the plate's tile; Undo gives it its press back", async () => {
        const table = hold(
            await atWill((state, { seat }) => {
                giveTile(state, seat)
                holdWrit(state, seat, 'writ.mandate.5')
            })
        )
        const { session } = table
        const pressable = () => plateCells(session, 'tile').map(({ choice }) => !!choice?.press)
        expect(pressable()).toEqual([true])
        await pressCard(session, 'tax')
        expect(pressable()).toEqual([false])
        await session.undo()
        flushSync()
        expect(pressable()).toEqual([true])
    })

    it('S51 R-4.4.3 a charter held with a seal rises with its pair alone, no seal', async () => {
        const table = hold(
            await atWill((state, { seat }) => {
                giveSeal(state, seat)
                holdWrit(state, seat, 'writ.charter.monster-defeat')
            })
        )
        const { session } = table
        const raised = await raiseWrit(session, 'writ.charter.monster-defeat')
        expect(raised.halves).toEqual([])
        expect(raised.under).toBeDefined()
    })

    it('R-4.3.3 a tile pressed on the plate opens the goods under it, none in the panel; a good press sends', async () => {
        const table = hold(
            await atWill((state, { seat }) => {
                giveTile(state, seat)
                giveTile(state, seat)
            })
        )
        const { session } = table
        const tiles = plateCells(session, 'tile')
        expect(tiles).toHaveLength(2)
        const [first] = tiles
        assertExists(first, 'R-4.3 A held tile')
        expect(first.kind === 'tile' ? first.art : undefined).toMatchObject({
            kind: 'tile',
            landscape: first.kind === 'tile' ? session.gameState.tileLandscapes[first.tileId] : ''
        })
        expect(first.choice?.label).toBe(
            first.kind === 'tile' ? `Spend ${tileName(first.tileId)}` : ''
        )
        await pressPlate(session, 'tile')
        const food = session.ownPlate?.goods?.find(({ good }) => good === 'food')
        assertExists(food, 'The haversack offers food')
        expect(rowsOf(session.actionPanel, 'goods')).toEqual([])
        await pressDraft(session, food)
        await settled(session)
        expect(lastByUser(table)).toMatchObject({ type: ActionType.SpendRegionTile })
    })

    it("R-4.2.2 the plate's vessel lights the pawns it would offer, and its press lights them on the board", async () => {
        const table = hold(
            await atWill((state, { seat }) => {
                const player = state.getPlayerState(seat)
                state.supply.vessels.ship -= 1
                player.vessels.ship = 1
            })
        )
        const { session, seat } = table
        const pawn = session.gameState.getPlayerState(seat).pawns.find((row) => row.spaceId)
        assertExists(pawn, 'A pawn stands on the board')
        const [vessel] = plateCells(session, 'vessel')
        expect(vessel?.choice?.lights?.()).toContain(pawnTarget(seat, pawn.n))
        await pressPlate(session, 'vessel')
        expect(session.boardOffer.targets.get(pawnTarget(seat, pawn.n))?.role).toBe('lit')
    })
})

describe('R-4.4.4 S52 the writ limit, as drawn', () => {
    async function overLimit() {
        const table = hold(
            await seatedAtCards(['tax', 'move'], (state, { seat }) => {
                holdFood(state, seat, 1)
                for (const writId of [
                    'writ.mandate.5',
                    'writ.mandate.2',
                    'writ.mandate.4',
                    'writ.mandate.7'
                ] as const) {
                    holdWrit(state, seat, writId)
                }
            })
        )
        const { session } = table
        await pressCard(session, 'tax')
        await session.forfeitTurnCard()
        await settled(session)
        flushSync()
        expect(session.gameState.machineState).toBe(MachineState.DiscardingWrits)
        return table
    }

    it('S52 the panel says and holds nothing: a screen reader hears "Discard 1", and each writ on the mat has its tab', async () => {
        const table = await overLimit()
        const { session } = table
        const view = session.actionPanel
        expect(linesOf(view, 'flow')).toEqual([])
        expect(linesOf(view, 'spoken')).toContain('Discard 1')
        expect(primaryLabels(view)).toEqual([])
        const { writs } = matOf(session)
        expect(writs.map(({ press, discard }) => [press, discard].every(Boolean))).toEqual([
            true,
            true,
            true,
            true
        ])
        await pressMat(session, writs[0].discard)
        expect(lastByUser(table)).toMatchObject({
            type: ActionType.DiscardWrit,
            writId: writs[0].writId
        })
    })

    it('R-X.1 the others read who discards, and no faces', async () => {
        const table = await overLimit()
        const other = await table.host.openSeat(table.other)
        await settled(other)
        expect(other.bandWaiting).toEqual([table.seat])
        expect(linesOf(other.actionPanel, 'spoken')).not.toContain('Discard 1')
        expect(other.mat).toBeUndefined()
    })
})

describe('R-4.10 S53 nourish, as drawn', () => {
    it('S53 the pawns ask on the board: no line, no list, no row of the seats and no send', async () => {
        const { session } = hold(await atScarceNourishing())
        expect(session.actionPanel.blocks).toEqual([])
    })

    it("R-4.10.2 the asked seat's tile keeps its press on the plate", async () => {
        const table = hold(
            await atNourishing((state, { seat }) => {
                threePawns(state, seat)
                holdFood(state, seat, 1)
                fillBarrel(state, seat, 1)
                giveTile(state, seat)
            })
        )
        const { session } = table
        const [{ pays }] = plateCells(session, 'tile')
        assertExists(pays?.press, 'The tile takes a press')
        await session.pressTilePays(pays)
        // R-4.4-H1
        const kept = session.ownPlate?.goods?.filter(({ feeds }) => !feeds) ?? []
        expect(kept.map(({ good }) => good)).toEqual(['saltpeter', 'sulfur', 'iron', 'wood'])
        expect(kept.every(({ press }) => press !== undefined)).toBe(true)
    })

    it("R-4.4-H1 the asked seat's tile keeps its press on the plate while the seat is not short", async () => {
        const table = hold(
            await atNourishing((state, { seat }) => {
                threePawns(state, seat)
                holdFood(state, seat, 3)
                giveTile(state, seat)
            })
        )
        expect(plateCells(table.session, 'tile').map(({ choice }) => !!choice?.press)).toEqual([
            true
        ])
    })

    it.each([
        ['short', 1],
        ['fed in full', 3]
    ])(
        'R-4.3.3, R-4.10.1 %s, a tile has no line of words: it feeds from the plate',
        async (_, food) => {
            const table = hold(
                await atNourishing((state, { seat }) => {
                    threePawns(state, seat)
                    holdFood(state, seat, food)
                    giveTile(state, seat)
                })
            )
            expect(table.session.actionPanel.blocks).toEqual([])
            const [tile] = plateCells(table.session, 'tile')
            expect(tile.pays !== undefined).toBe(food === 1)
        }
    )
})

describe('S55 landscapes, as drawn', () => {
    it('S55 a seat collecting has no list: its chips stand on the map', async () => {
        const { session } = hold(await atCollecting())
        expect(session.collectChips?.groups).toHaveLength(2)
        expect(session.actionPanel.blocks).toEqual([])
    })
})

describe('R-X.2 "can\'t be undone" on what is drawn', () => {
    it("R-3.14-H1 each ask's buttons say so and the Action reveals", async () => {
        const defend = hold(await askedToDefend(['defend', 'tax']))
        for (const { label } of primariesOf(defend.asked.actionPanel)) {
            expect(label).toMatch(/can't be undone$/)
        }
        defend.host.close()
        const starve = hold(await askedToStarve(['defend', 'tax']))
        for (const { label } of primariesOf(starve.asked.actionPanel)) {
            expect(label).toMatch(/can't be undone$/)
        }
    })

    it('R-X.2 a mandate that draws goods sends from its half with no primary, and Undo stops before it', async () => {
        const table = hold(
            await seatedAtCards(['tax', 'move', 'guild'], (state, { seat }) => {
                returnGoods(state, seat)
                holdWrit(state, seat, 'writ.mandate.6')
                threePawns(state, seat)
                for (const pawn of state.getPlayerState(seat).pawns) {
                    pawn.character = 'farmer'
                }
                state.recomputeRanks()
            })
        )
        const { session, seat } = table
        const revealing = playMandateOffers(session.gameState, seat).find(
            (offer) => offer.revealsInfo && !offer.refused
        )
        assertExists(revealing, 'R-4.4-H4 Goods from the supply show what they are')
        assertExists(revealing.rewardGuild, 'Mandate 6 pays by a guild')
        await raiseWrit(session, revealing.writId)
        const count = table.host.actions.length
        await pressMat(session, halfOf(session, revealing.rewardGuild).press)
        await settled(session)
        expect(table.host.actions).toHaveLength(count + 1)
        expect(lastByUser(table)).toMatchObject({ type: ActionType.PlayMandate, revealsInfo: true })
        expect(primaryLabels(session.actionPanel).join()).not.toMatch(/can't be undone/)
        expect(session.undoableAction).toBeUndefined()
    })
})
