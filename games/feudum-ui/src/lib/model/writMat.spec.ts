import { giveTile, giveVessel, holdWrit } from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import { assertExists } from '@tabletop/common'
import { ActionType, MachineState, type HydratedFeudumGameState } from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { holdFood, seatedAtCards, type SeatTable } from '$lib/testing/followUpTable.js'
import { settled } from '$lib/testing/sessionHarness.js'
import { allSentBy, pickCard, pressTarget, undo } from '$lib/testing/sessionSteps.js'
import { giveGood, returnGoods } from '$lib/testing/turnTable.js'
import { halfTilesPay } from './writMat.js'
import {
    halfOf as half,
    matOf,
    pressMat as press,
    raiseWrit as raise,
    writOf,
    writsPlayed as played
} from '$lib/testing/matSteps.js'

let table: SeatTable | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    table?.host.close()
    table = undefined
    vi.restoreAllMocks()
})

const Mandate5 = 'writ.mandate.5'
const Sword = 'writ.mandate.3'
const Charter = 'writ.charter.central-kingdom'

type Arrange = (state: HydratedFeudumGameState, seat: string, other: string) => void

/** R-4.4-H1 */
async function atTheMat(arrange: Arrange = () => undefined): Promise<SeatTable> {
    table = await seatedAtCards(['tax', 'move', 'guild'], (state, { seat, other }) => {
        returnGoods(state, seat)
        holdWrit(state, seat, Mandate5)
        holdWrit(state, seat, Sword)
        holdWrit(state, seat, Charter)
        arrange(state, seat, other)
    })
    expect(table.session.gameState.machineState).toBe(MachineState.PlayingCards)
    return table
}

describe('R-4.4-H1 The mat beside the hand', () => {
    it("R-4.4.2 the viewer's own writs, from State alone; its tiles and vessels are on the plate, not the mat", async () => {
        const { session, seat } = await atTheMat((state, seat) => {
            holdFood(state, seat, 1)
            giveTile(state, seat)
            giveVessel(state, seat, 'ship')
        })
        const mat = matOf(session)
        expect(mat.playerId).toBe(seat)
        expect(mat.writs.map(({ writId }) => writId)).toEqual([Mandate5, Sword, Charter])
        expect(mat).not.toHaveProperty('tiles')
        expect(mat).not.toHaveProperty('vessels')
        expect(mat.raised).toBeUndefined()
    })

    it('a seat holding tiles and a vessel but no writ has no mat', async () => {
        table = await seatedAtCards(['tax', 'move'], (state, { seat }) => {
            returnGoods(state, seat)
            giveTile(state, seat)
            giveVessel(state, seat, 'ship')
        })
        expect(table.session.mat).toBeUndefined()
    })

    it('a seat holding nothing has no mat', async () => {
        table = await seatedAtCards(['tax', 'move'], (state, { seat }) => {
            returnGoods(state, seat)
        })
        expect(table.session.mat).toBeUndefined()
    })

    it('R-4.4.2 at rest no writ is marked, and a mandate, the sword and the charter all press', async () => {
        const { session } = await atTheMat((state, seat) => {
            holdFood(state, seat, 1)
        })
        for (const writId of [Mandate5, Sword, Charter]) {
            const writ = writOf(session, writId)
            expect(writ.press).toBeDefined()
            expect(Object.keys(writ).sort()).toEqual(['label', 'press', 'raised', 'writId'])
        }
    })

    it('a press raises the writ as a staged pick: it sends nothing, and Undo drops it first', async () => {
        const turn = await atTheMat((state, seat) => {
            holdFood(state, seat, 1)
        })
        const { session } = turn
        await raise(session, Mandate5)
        expect(writOf(session, Mandate5).raised).toBe(true)
        expect(allSentBy(turn)).toEqual([])
        await undo(session)
        expect(matOf(session).raised).toBeUndefined()
        expect(allSentBy(turn)).toEqual([])
    })

    it('R-4.4.2 a raised mandate lights its two printed halves, each with its cost and what it gives', async () => {
        const { session } = await atTheMat((state, seat) => {
            holdFood(state, seat, 1)
            giveGood(state, seat, 'wood')
        })
        const raised = await raise(session, Mandate5)
        expect(raised.halves.map(({ key }) => key)).toEqual([
            'writ.mandate.5.alt.1',
            'writ.mandate.5.alt.2'
        ])
        const [a, b] = raised.halves
        expect(a.side).toBe('left')
        expect(b.side).toBe('right')
        expect(a.costs).toEqual([{ kind: 'good', good: 'food', count: 1 }])
        expect(a.gives).toEqual([{ kind: 'shilling', count: 3 }])
        expect(b.costs).toEqual([
            { kind: 'good', good: 'wood', count: 1 },
            { kind: 'good', good: 'food', count: 1 }
        ])
        expect(b.gives).toEqual([{ kind: 'shilling', count: 7 }])
        expect(a.press).toBeDefined()
        expect(b.press).toBeDefined()
        expect(a.box[0] + a.box[2]).toBeLessThanOrEqual(b.box[0])
        expect(raised.under).toBeDefined()
    })

    it('R-4.3.3 a half short of a good a tile can bring rings that good red, and takes a press as the payable half does', async () => {
        const { session } = await atTheMat((state, seat) => {
            holdFood(state, seat, 1)
            giveTile(state, seat)
        })
        await raise(session, Mandate5)
        const b = half(session, 'writ.mandate.5.alt.2')
        expect(b.costs).toEqual([
            { kind: 'good', good: 'wood', count: 1, short: true },
            { kind: 'good', good: 'food', count: 1 }
        ])
        expect(b.press).toBeDefined()
        expect(half(session, 'writ.mandate.5.alt.1').press).toBeDefined()
    })

    it('R-4.4.3, R-4.4-H1 a charter and a weapon outside an attack get only the under-the-deck chip and the cross', async () => {
        const { session } = await atTheMat((state, seat) => {
            holdFood(state, seat, 1)
            giveGood(state, seat, 'iron')
        })
        for (const writId of [Charter, Sword]) {
            const raised = await raise(session, writId)
            expect(raised.halves).toEqual([])
            expect(raised.under).toBeDefined()
            await press(session, raised.lower)
        }
    })
})

describe('R-4.4.2, R-4.4.4 What the raised writ sends', () => {
    it('R-4.4.4 the chip sends DiscardWrit, and only it', async () => {
        const turn = await atTheMat()
        const { session, seat } = turn
        const raised = await raise(session, Charter)
        await press(session, raised.under)
        expect(played(allSentBy(turn))).toEqual([{ type: ActionType.DiscardWrit, writId: Charter }])
        expect(session.gameState.getPlayerState(seat).writs).toEqual([Mandate5, Sword])
        expect(matOf(session).raised).toBeUndefined()
    })

    it('R-4.4.2 a press on half A sends PlayMandate with A, and only it', async () => {
        const turn = await atTheMat((state, seat) => {
            holdFood(state, seat, 1)
            giveGood(state, seat, 'wood')
        })
        const { session, seat } = turn
        await raise(session, Mandate5)
        const shillings = session.gameState.getPlayerState(seat).shillings
        await press(session, half(session, 'writ.mandate.5.alt.1').press)
        expect(played(allSentBy(turn))).toEqual([
            {
                type: ActionType.PlayMandate,
                writId: Mandate5,
                alternative: 'writ.mandate.5.alt.1'
            }
        ])
        expect(session.gameState.getPlayerState(seat).shillings).toBe(shillings + 3)
    })

    it('R-4.4.2 a press on half B sends PlayMandate with B, and only it', async () => {
        const turn = await atTheMat((state, seat) => {
            holdFood(state, seat, 1)
            giveGood(state, seat, 'wood')
        })
        const { session } = turn
        await raise(session, Mandate5)
        await press(session, half(session, 'writ.mandate.5.alt.2').press)
        expect(played(allSentBy(turn))).toEqual([
            {
                type: ActionType.PlayMandate,
                writId: Mandate5,
                alternative: 'writ.mandate.5.alt.2'
            }
        ])
    })

    it('the red cross lowers the writ and sends nothing', async () => {
        const turn = await atTheMat((state, seat) => {
            holdFood(state, seat, 1)
        })
        const { session } = turn
        const raised = await raise(session, Mandate5)
        await press(session, raised.lower)
        expect(matOf(session).raised).toBeUndefined()
        expect(allSentBy(turn)).toEqual([])
    })

    it('Undo after a discard and after mandate 5 puts the writ back on the mat', async () => {
        const turn = await atTheMat((state, seat) => {
            holdFood(state, seat, 1)
        })
        const { session } = turn
        await press(session, (await raise(session, Charter)).under)
        expect(matOf(session).writs.map(({ writId }) => writId)).toEqual([Mandate5, Sword])
        await undo(session)
        expect(matOf(session).writs.map(({ writId }) => writId)).toEqual([Mandate5, Sword, Charter])
        await raise(session, Mandate5)
        await press(session, half(session, 'writ.mandate.5.alt.1').press)
        expect(matOf(session).writs.map(({ writId }) => writId)).toEqual([Sword, Charter])
        await undo(session)
        expect(matOf(session).writs.map(({ writId }) => writId)).toEqual([Mandate5, Sword, Charter])
    })
})

describe('R-X.1, R-4.4-H5 Another seat', () => {
    it('another seat on its own screen sees its own writs, and the same discard on a raised writ', async () => {
        const turn = await atTheMat((state, seat, other) => {
            holdFood(state, seat, 1)
            holdFood(state, other, 1)
            holdWrit(state, other, 'writ.mandate.8')
        })
        const other = await turn.host.openSeat(turn.other)
        await settled(other)
        const mat = matOf(other)
        expect(mat.playerId).toBe(turn.other)
        // docs/hidden-information.md: the turn seat's writs are not on this seat's mat.
        expect(mat.writs.map(({ writId }) => writId)).toEqual(['writ.mandate.8'])
        const raised = await raise(other, 'writ.mandate.8')
        expect(raised.halves).toEqual([])
        await press(other, raised.under)
        expect(turn.host.sent.get(turn.other)?.map(({ type }) => type)).toEqual([
            ActionType.DiscardWrit
        ])
    })

    it('R-5.1 a spectator has no mat', async () => {
        const turn = await atTheMat()
        const spectator = await turn.host.openSpectator()
        await settled(spectator)
        expect(spectator.mat).toBeUndefined()
    })
})

describe('R-4.4-H1 the half a raised mandate’s tiles pay for', () => {
    const payable = { wildTileNeeded: true }
    const paidByGoods = { wildTileNeeded: false }

    it('the lone half short of a good; with two such, the one picked', () => {
        expect(halfTilesPay([paidByGoods, payable], undefined)).toBe(payable)
        const other = { wildTileNeeded: true }
        expect(halfTilesPay([payable, other], undefined)).toBeUndefined()
        expect(halfTilesPay([payable, other], other)).toBe(other)
        expect(halfTilesPay([payable, paidByGoods], paidByGoods)).toBeUndefined()
    })

    it.each(['You need 3 status stars in that guild.', 'The general supply has no ship.'])(
        'none a tile can’t make playable: %s',
        (refused) => {
            const short = { wildTileNeeded: true, refused }
            expect(halfTilesPay([paidByGoods, short], undefined)).toBeUndefined()
            expect(halfTilesPay([paidByGoods, short], short)).toBeUndefined()
            expect(halfTilesPay([payable, short], undefined)).toBe(payable)
        }
    )
})

describe('R-4.4-H1 The mat while a card is in play', () => {
    it('a picked card leaves the mat live; a staged pick on the board holds it', async () => {
        const turn = await atTheMat((state, seat) => {
            holdFood(state, seat, 1)
        })
        const { session } = turn
        pickCard(session, 'move')
        flushSync()
        expect(session.turn.card).toBe('move')
        expect(writOf(session, Mandate5).press).toBeDefined()
        const [first] = session.boardOffer.targets.keys()
        assertExists(first, 'The Move lights a piece')
        await pressTarget(session, first)
        expect(writOf(session, Mandate5).press).toBeUndefined()
    })

    it("a raised writ dims the board's picks, so nothing pressable lies under it", async () => {
        const turn = await atTheMat((state, seat) => {
            holdFood(state, seat, 1)
        })
        const { session } = turn
        pickCard(session, 'move')
        flushSync()
        expect(session.boardOffer.targets.size).toBeGreaterThan(0)
        await raise(session, Mandate5)
        expect(session.boardOffer.targets.size).toBe(0)
        await press(session, matOf(session).raised?.lower)
        expect(session.boardOffer.targets.size).toBeGreaterThan(0)
        expect(session.turn.card).toBe('move')
    })
})
