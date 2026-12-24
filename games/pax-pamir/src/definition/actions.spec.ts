import { describe, expect, it } from 'vitest'
import { assert } from '@tabletop/common'
import { Side } from '../actions/standard.js'
import { Empire } from '../components/empires.js'
import { CARDS } from '../components/cards.js'
import { Mode, SpecialAction } from '../components/modes.js'
import { Connection, Region } from '../components/regions.js'
import { TargetKind } from '../model/campaign.js'
import { influence, rulerOf } from '../model/influence.js'
import { purchasePayments, rightmostDue, rowEndDue, slotOf } from '../model/market.js'
import { PieceKind, SpyPost } from '../model/pieces.js'
import { cardActionProblem } from '../model/specials.js'
import { AskKind, TaskKind } from '../model/tasks.js'
import { lay, openTable, spy } from '../testing/position.js'
import type { Table } from '../testing/table.js'
import { ActionType } from './actions.js'
import { MachineState } from './states.js'

const { British, Russian, Afghan } = Empire

function rupeesOn(table: Table, cardId: number): number {
    return slotOf(table.hydrated.market, cardId)?.card.rupees ?? 0
}

function seats(table: Table): string[] {
    return table.state.turnManager.turnOrder
}

describe('buying a card', () => {
    it('puts a rupee on every card to the left and brings the card’s own', () => {
        const table = openTable([British, Russian])
        const [me] = seats(table)
        table.edit((state) => {
            const slot = slotOf(state.market, 11)
            assert(slot, 'The card is on offer')
            slot.card.rupees = 2
        })
        table.act(me, { type: ActionType.BuyCard, cardId: 11 })
        const state = table.hydrated
        expect(state.getPlayerState(me).hand).toEqual([11])
        expect(state.getPlayerState(me).rupees).toBe(4 - 3 + 2)
        expect([2, 4, 5].map((cardId) => rupeesOn(table, cardId))).toEqual([1, 1, 1])
        // E3.4: not a card the player has just paid.
        expect(() => table.act(me, { type: ActionType.BuyCard, cardId: 2 })).toThrow(/rupee/)
    })

    it('pays the other row for a vacant space, and costs double in a Military Struggle', () => {
        const table = openTable([British, Russian], { regime: Mode.Military })
        table.edit((state) => {
            state.market[0][0] = null
        })
        const { market, regime } = table.hydrated
        const slot = slotOf(market, 5)
        assert(slot, 'The card is on offer')
        expect(purchasePayments(market, regime, slot)).toEqual([
            { cardId: 16, amount: 2 },
            { cardId: 4, amount: 2 }
        ])
    })

    it('needs room in the hand', () => {
        const table = openTable([British, Russian])
        const [me] = seats(table)
        table.act(me, { type: ActionType.BuyCard, cardId: 2 })
        expect(() => table.act(me, { type: ActionType.BuyCard, cardId: 16 })).toThrow(/room/)
    })
})

describe('costs paid to the rightmost cards', () => {
    it('go one to a card across both rows', () => {
        const { market } = openTable([British, Russian]).hydrated
        expect(rightmostDue(market, 2)).toEqual({ sure: [14, 26], either: [] })
        expect(rightmostDue(market, 6)).toEqual({ sure: [14, 26, 13, 25, 11, 24], either: [] })
        market[0][5] = null
        expect(rightmostDue(market, 2)).toEqual({ sure: [26], either: [13, 25] })
        expect(rowEndDue(market)).toEqual({ sure: [], either: [13, 26] })
    })

    it('leave the last rupee to the player where two cards are level', () => {
        const table = openTable([British, Russian])
        const [me] = seats(table)
        table.edit((state) => {
            lay(state, me, 68)
            state.market[0][5] = null
        })
        const gift = { type: ActionType.BuyGift, cardId: 68, gift: 2 }
        expect(() => table.act(me, gift)).toThrow(/last rupee/)
        expect(() => table.act(me, { ...gift, payeeId: 24 })).toThrow(/last rupee/)
        table.act(me, { ...gift, payeeId: 25 })
        expect([13, 25, 26].map((cardId) => rupeesOn(table, cardId))).toEqual([0, 1, 1])
    })
})

describe('playing a card', () => {
    it('pays a rupee to the owner of each tribe there and places its units', () => {
        const table = openTable([British, Russian])
        const [me, other] = seats(table)
        table.edit((state) => {
            state.getPlayerState(me).hand = [27]
            state.addTribes(Region.Herat, other, 2)
            state.addTribes(Region.Herat, me, 1)
        })
        table.act(me, { type: ActionType.PlayCard, cardId: 27, side: Side.Left })
        const state = table.hydrated
        expect(state.getPlayerState(me).rupees).toBe(2)
        expect(state.getPlayerState(other).rupees).toBe(6)
        expect(state.armies(Region.Herat, British)).toBe(2)
    })

    it('takes the toll its owner has agreed to', () => {
        const table = openTable([British, Russian])
        const [me, other] = seats(table)
        table.edit((state) => {
            state.getPlayerState(me).hand = [27]
            state.addTribes(Region.Herat, other, 6)
        })
        expect(() =>
            table.act(me, { type: ActionType.PlayCard, cardId: 27, side: Side.Left })
        ).toThrow(/pay the tribes/)
        const ask = { kind: AskKind.Toll, playerId: other, region: Region.Herat, rupees: 3 }
        table.act(me, { type: ActionType.AskPlayer, ask })
        expect(table.state.activePlayerIds).toEqual([other])
        table.act(other, { type: ActionType.AnswerPlayer, agreed: true })
        table.act(me, { type: ActionType.PlayCard, cardId: 27, side: Side.Left })
        expect(table.hydrated.getPlayerState(other).rupees).toBe(7)
    })

    it('a Patriot of another empire costs the old loyalty, its prizes, gifts and Patriots', () => {
        const table = openTable([British, Russian, Afghan])
        const [me, other] = seats(table)
        table.edit((state) => {
            const player = state.getPlayerState(me)
            player.hand = [31]
            player.prizes = [38]
            player.gifts = [2]
            lay(state, me, 32, 25)
            spy(state, other, 32, SpyPost.Patriot)
        })
        table.act(me, { type: ActionType.PlayCard, cardId: 31, side: Side.Right })
        const state = table.hydrated
        const player = state.getPlayerState(me)
        expect(player.loyalty).toBe(Russian)
        expect(player.loyaltyCard).toBeUndefined()
        expect(player.prizes).toEqual([])
        expect(player.gifts).toEqual([])
        expect(player.tableau.map((card) => card.cardId)).toEqual([25, 31])
        expect(state.spySeats(other)).toEqual([])
        // The units are the new empire's, and the Informants put a spy on the card.
        expect(state.armies(Region.Transcaspian, Russian)).toBe(1)
        expect(state.tableauCard(31).spies).toEqual([{ playerId: me, post: SpyPost.Card }])
        expect(influence(state, player, Russian)).toBe(1)
    })

    describe('when the debt of a lost Patriot takes the card just played', () => {
        // Russo-Persian Trade is a Leveraged Russian Patriot of rank 2, and there is no rupee to
        // pay for it.
        function indebted(cardId: number, ...others: number[]) {
            const table = openTable([Russian, Afghan])
            const [me] = seats(table)
            table.edit((state) => {
                const player = state.getPlayerState(me)
                player.hand = [cardId]
                player.rupees = 0
                lay(state, me, 92, ...others)
            })
            table.act(me, { type: ActionType.PlayCard, cardId, side: Side.Right })
            return { table, me }
        }

        it('places no spies, as there is no card for them', () => {
            const alone = indebted(1)
            expect(alone.table.state.machineState).toBe(MachineState.Acting)
            expect(alone.table.hydrated.getPlayerState(alone.me).tableau).toEqual([])

            const { table, me } = indebted(1, 3)
            const card = (cardId: number) => ({ kind: PieceKind.Card, cardId })
            table.act(me, { type: ActionType.PayDebt, piece: card(1) })
            expect(table.state.machineState).toBe(MachineState.Acting)
            expect(table.hydrated.getPlayerState(me).tableau).toEqual([])
            expect(table.hydrated.cubesInPlay(me)).toEqual([])
        })

        it('places the armies of the loyalty the player is left with', () => {
            const { table, me } = indebted(43)
            const state = table.hydrated
            expect(state.getPlayerState(me).loyalty).toBe(Afghan)
            expect(state.armies(Region.Punjab, British)).toBe(0)
            expect(state.armies(Region.Punjab, Afghan)).toBe(3)
        })
    })

    it('chooses a connection for each road and the units to move when none are left', () => {
        const table = openTable([British, Russian])
        const [me] = seats(table)
        table.edit((state) => {
            state.getPlayerState(me).hand = [71]
            state.addArmies(Region.Punjab, British, 9)
        })
        table.act(me, { type: ActionType.PlayCard, cardId: 71, side: Side.Left })
        expect(table.state.machineState).toBe(MachineState.PlacingUnits)
        const herat = Connection.PersiaHerat
        expect(() =>
            table.act(me, { type: ActionType.PlaceUnit, connection: Connection.KabulPunjab })
        ).toThrow(/region on the card/)
        table.act(me, { type: ActionType.PlaceUnit, connection: herat })
        expect(() => table.act(me, { type: ActionType.PlaceUnit, connection: herat })).toThrow(
            /unit to move/
        )
        const moved = { kind: PieceKind.Army, region: Region.Punjab }
        table.act(me, { type: ActionType.PlaceUnit, connection: herat, moved })
        const state = table.hydrated
        expect(state.roads(herat, British)).toBe(2)
        expect(state.armies(Region.Punjab, British)).toBe(8)
        expect(state.machineState).toBe(MachineState.Acting)
    })
})

describe('with no units left in the supply', () => {
    // Two armies or two roads to place, and all ten cylinders in play.
    it.each([
        { cardId: 28, moved: { kind: PieceKind.Army, region: Region.Persia } },
        {
            cardId: 71,
            moved: { kind: PieceKind.Road, connection: Connection.PersiaHerat },
            connection: Connection.PersiaHerat
        }
    ])('one press leaves them all where they are', ({ cardId, ...choice }) => {
        const table = openTable([British, Russian])
        const [me] = seats(table)
        table.edit((state) => {
            state.getPlayerState(me).hand = [cardId]
            state.addArmies(Region.Punjab, British, 8)
            state.addArmies(Region.Persia, British, 1)
            state.addRoads(Connection.PersiaHerat, British, 1)
        })
        table.act(me, { type: ActionType.PlayCard, cardId, side: Side.Right })
        expect(table.state.tasks).toMatchObject([{ count: 2 }])
        const { units } = table.state
        table.act(me, { type: ActionType.PlaceUnit, ...choice })
        expect(table.state.units).toEqual(units)
        expect(table.state.machineState).toBe(MachineState.Acting)
    })
})

describe('two discards', () => {
    it('earn a rupee from a card or a player', () => {
        const table = openTable([British, Russian])
        const [me, other] = seats(table)
        table.edit((state) => {
            state.getPlayerState(me).hand = [27, 28]
        })
        table.act(me, { type: ActionType.DiscardCard, cardId: 27 })
        table.act(me, { type: ActionType.DiscardCard, cardId: 28 })
        expect(table.state.machineState).toBe(MachineState.TakingRupee)
        table.act(me, { type: ActionType.TakeRupee, fromPlayerId: other })
        expect(table.hydrated.getPlayerState(me).rupees).toBe(5)
    })
})

describe('actions in a turn', () => {
    it('cost nothing in their own regime, but a card acts once', () => {
        const table = openTable([British, Russian], { regime: Mode.Military })
        const [me] = seats(table)
        table.edit((state) => {
            lay(state, me, 25)
            state.addArmies(Region.Punjab, British, 1)
        })
        const march = { from: Region.Punjab, to: Region.Kabul, armies: 1, payeeId: 14 }
        table.act(me, { type: ActionType.Campaign, cardId: 25, ...march })
        expect(table.state.turn.actionsLeft).toBe(2)
        expect(() => table.act(me, { type: ActionType.Campaign, cardId: 25 })).toThrow(/already/)
        expect(() => table.act(me, { type: ActionType.EndTurn })).toThrow(/two actions/)
    })
})

describe('Travel', () => {
    it('follows the ring of tableaus and joins the bands of other players’ cards', () => {
        const table = openTable([British, Russian, Afghan])
        const [me, second, third] = seats(table)
        table.edit((state) => {
            lay(state, me, 3, 25)
            lay(state, second, 30)
            lay(state, third, 32, 33)
            spy(state, me, 3)
            spy(state, me, 25)
        })
        const to = (cardId: number, post: SpyPost) => ({ cardId, post })
        const start = to(3, SpyPost.Card)
        // From the left end the ring runs on to the last seat's right end.
        const far = [{ from: start, to: to(32, SpyPost.Prize) }]
        table.act(me, { type: ActionType.Travel, cardId: 3, legs: far })
        const state = table.hydrated
        const player = state.getPlayerState(me)
        expect(influence(state, player, Russian)).toBe(1)
        expect(influence(state, player, British)).toBe(1)
    })

    it('takes two steps to change place on a card', () => {
        const table = openTable([British, Russian])
        const [me, other] = seats(table)
        table.edit((state) => {
            lay(state, me, 2)
            lay(state, other, 30)
            spy(state, me, 30)
        })
        const legs = [
            {
                from: { cardId: 30, post: SpyPost.Card },
                to: { cardId: 30, post: SpyPost.Patriot }
            }
        ]
        expect(() => table.act(me, { type: ActionType.Travel, cardId: 2, legs })).toThrow(/far/)
    })
})

describe('Bribe', () => {
    it('moves the card with its spies, and a highest political card brings a coup', () => {
        const table = openTable([British, Russian], { regime: Mode.Intelligence })
        const [me, other] = seats(table)
        table.edit((state) => {
            state.getPlayerState(me).rupees = 6
            lay(state, me, 13)
            lay(state, other, 46, 45, 58)
            spy(state, me, 46, SpyPost.Prize)
            spy(state, other, 46)
            state.addTribes(Region.Punjab, other, 2)
        })
        // Rank 1 among other rank 1 political cards: no coup.
        table.act(me, { type: ActionType.Bribe, cardId: 13, targetId: 46, side: Side.Right })
        let state = table.hydrated
        expect(state.tribes(Region.Punjab, other)).toBe(2)
        expect(state.getPlayerState(me).loyalty).toBe(Afghan)
        expect(state.getPlayerState(me).rupees).toBe(4)
        expect(state.tableauCard(46).spies).toEqual([
            { playerId: me, post: SpyPost.Card },
            { playerId: other, post: SpyPost.Card }
        ])

        table.edit((position) => {
            position.turn.used = []
            lay(position, other, 56)
            spy(position, me, 56)
        })
        table.act(me, { type: ActionType.Bribe, cardId: 13, targetId: 56, side: Side.Right })
        state = table.hydrated
        expect(state.tribes(Region.Punjab, other)).toBe(0)
        expect(state.tribes(Region.Punjab, me)).toBe(2)
    })
})

describe('Assassinate', () => {
    it('costs the spy and two rupees, and makes the owner pay for a leveraged card', () => {
        const table = openTable([British, Russian], { regime: Mode.Intelligence })
        const [me, other] = seats(table)
        table.edit((state) => {
            lay(state, me, 2)
            lay(state, other, 83, 25)
            state.getPlayerState(other).rupees = 0
            state.addTribes(Region.Persia, other, 1)
            spy(state, me, 83)
        })
        table.act(me, {
            type: ActionType.Assassinate,
            cardId: 2,
            targetId: 83,
            takePrize: true
        })
        // Bank is rank 2: with no rupees, two cubes or cards are due, and there are just two.
        expect(table.state.machineState).toBe(MachineState.PayingDebt)
        expect(table.state.activePlayerIds).toEqual([other])
        table.act(other, { type: ActionType.PayDebt, piece: { kind: PieceKind.Card, cardId: 25 } })
        const state = table.hydrated
        expect(state.machineState).toBe(MachineState.Acting)
        expect(state.tribes(Region.Persia, other)).toBe(0)
        expect(state.getPlayerState(me).prizes).toEqual([83])
        expect(state.getPlayerState(me).loyalty).toBe(Russian)
        expect([14, 26].map((cardId) => rupeesOn(table, cardId))).toEqual([1, 1])
        // The British Favor pays once the debt is settled. Nobody has British influence, so it
        // falls to the player with more military stars or rupees.
        expect(state.getPlayerState(me).rupees).toBe(3)
    })
})

describe('Tax', () => {
    it('is for the ruler, from cards of the region and beyond the tax shelter', () => {
        const table = openTable([British, Russian, British])
        const [me, second, third] = seats(table)
        table.edit((state) => {
            lay(state, me, 54)
            lay(state, second, 68)
            lay(state, third, 23)
            state.addTribes(Region.Kabul, me, 1)
            state.addTribes(Region.Kabul, second, 1)
            state.addArmies(Region.Kabul, British, 1)
        })
        const tax = (takings: unknown[]) =>
            table.act(me, { type: ActionType.Tax, cardId: 54, takings })
        expect(rulerOf(table.hydrated, Region.Kabul)?.playerId).toBe(me)
        table.edit((state) => state.addTribes(Region.Kabul, second, 2))
        expect(() => tax([])).toThrow(/do not rule/)
        table.edit((state) => state.addTribes(Region.Kabul, second, -2))
        expect(() => tax([{ playerId: second, rupees: 3 }])).toThrow(/more rupees/)
        table.edit((state) => {
            state.getPlayerState(second).rupees = 3
        })
        expect(() => tax([{ playerId: second, rupees: 2 }])).toThrow(/more than can be taxed/)
        const split = [23, 24].map((cardId) => ({ playerId: second, cardId, rupees: 1 }))
        expect(() => tax(split)).toThrow(/a player or from a card/)
        tax([
            { playerId: second, rupees: 1 },
            { playerId: third, rupees: 1 }
        ])
        expect(table.hydrated.getPlayerState(me).rupees).toBe(6)
        expect(table.state.turn.actionsLeft).toBe(2)
    })
})

describe('Campaign', () => {
    function war() {
        const table = openTable([British, Russian, Russian], { regime: Mode.Military })
        const [me, second, third] = seats(table)
        table.edit((state) => {
            lay(state, me, 43)
            state.addArmies(Region.Punjab, British, 3)
            state.addArmies(Region.Kabul, Russian, 1)
            state.addTribes(Region.Kabul, second, 1)
            state.addTribes(Region.Kabul, third, 2)
            state.addRoads(Connection.KabulHerat, Russian, 1)
        })
        const attack = {
            cardId: 43,
            from: Region.Punjab,
            to: Region.Kabul,
            payeeId: 14,
            defender: Russian
        }
        return { table, me, second, third, attack }
    }

    it('fights through the armies first, one for one, and overthrows', () => {
        const { table, me, second, attack } = war()
        table.edit((state) => lay(state, second, 52, 54))
        const tribe = { kind: TargetKind.Tribe, playerId: second }
        const campaign = { type: ActionType.Campaign, ...attack, armies: 2 }
        expect(() => table.act(me, { ...campaign, targets: [tribe] })).toThrow(/defending armies/)
        const road = { kind: TargetKind.Road, connection: Connection.KabulHerat }
        table.act(me, { ...campaign, targets: [{ kind: TargetKind.Army }, tribe, road] })
        expect(table.state.machineState).toBe(MachineState.Overthrown)
        table.act(second, { type: ActionType.LoseMinister, cardId: 52 })
        const state = table.hydrated
        expect(state.armies(Region.Kabul, British)).toBe(1)
        expect(state.armies(Region.Kabul, Russian)).toBe(0)
        expect(state.roads(Connection.KabulHerat, Russian)).toBe(0)
        expect(state.getPlayerState(second).tableau.map((card) => card.cardId)).toEqual([54])
        // No British road to Kabul, so there is a baggage train to pay. Nobody has influence with
        // the Afghans, whose Favor makes it cheap for the player with the most military stars.
        expect(state.getPlayerState(me).rupees).toBe(3)
    })

    it('ignores the armies with a spy’s intelligence, one’s own or lent', () => {
        const { table, me, second, third, attack } = war()
        table.edit((state) => {
            lay(state, second, 90)
            spy(state, third, 90)
            state.addRoads(Connection.KabulPunjab, British, 1)
        })
        const targets = Array.from({ length: 2 }, () => ({
            kind: TargetKind.Tribe,
            playerId: third
        }))
        const campaign = { type: ActionType.Campaign, ...attack, armies: 1, targets }
        expect(() => table.act(me, campaign)).toThrow(/defending armies/)
        const ask = { kind: AskKind.Intel, playerId: third, region: Region.Kabul }
        table.act(me, { type: ActionType.AskPlayer, ask })
        table.act(third, { type: ActionType.AnswerPlayer, agreed: true })
        table.act(me, campaign)
        const state = table.hydrated
        expect(state.tribes(Region.Kabul, third)).toBe(0)
        expect(state.armies(Region.Kabul, British)).toBe(1)
        expect(state.getPlayerState(me).rupees).toBe(4)
    })

    it('stops when the battle group is spent', () => {
        const { table, me, second, attack } = war()
        const targets = [{ kind: TargetKind.Army }, { kind: TargetKind.Tribe, playerId: second }]
        expect(() =>
            table.act(me, { type: ActionType.Campaign, ...attack, armies: 1, targets })
        ).toThrow(/No attacking armies/)
    })

    it('rides on the Favors: a cheaper baggage train and a higher rank', () => {
        const table = openTable([Afghan, Russian, British], { regime: Mode.Military })
        const [me, second] = seats(table)
        table.edit((state) => {
            lay(state, me, 25)
            state.getPlayerState(me).gifts = [2]
            state.addArmies(Region.Kabul, Afghan, 1)
            state.addTribes(Region.Punjab, second, 2)
            // Two spies on Russian bands against one Loyalty card.
            lay(state, second, 10, 50)
            spy(state, me, 10, SpyPost.Prize)
            spy(state, me, 50, SpyPost.Prize)
        })
        table.act(me, {
            type: ActionType.Campaign,
            cardId: 25,
            from: Region.Kabul,
            to: Region.Punjab,
            armies: 1,
            payeeId: 26,
            boosted: true,
            defender: Russian,
            targets: Array.from({ length: 2 }, () => ({
                kind: TargetKind.Tribe,
                playerId: second
            }))
        })
        expect(rupeesOn(table, 26)).toBe(1)
        expect(table.hydrated.getPlayerState(me).rupees).toBe(2)
        expect(table.hydrated.tribes(Region.Punjab, second)).toBe(0)
    })

    it('pays for the baggage before raising the rank for the attack', () => {
        const table = openTable([Afghan, Russian, Afghan], { regime: Mode.Military })
        const [me, second, third] = seats(table)
        table.edit((state) => {
            lay(state, me, 25)
            // Level in Afghan influence, the first player holds the Favor by a single rupee.
            state.getPlayerState(third).rupees = 3
            state.addArmies(Region.Kabul, Afghan, 1)
            state.addTribes(Region.Punjab, second, 2)
            lay(state, second, 10, 50)
            spy(state, me, 10, SpyPost.Prize)
            spy(state, me, 50, SpyPost.Prize)
        })
        const tribe = { kind: TargetKind.Tribe, playerId: second }
        table.act(me, {
            type: ActionType.Campaign,
            cardId: 25,
            from: Region.Kabul,
            to: Region.Punjab,
            armies: 1,
            payeeId: 26,
            boosted: true,
            defender: Russian,
            targets: [tribe, tribe]
        })
        expect(table.hydrated.getPlayerState(me).rupees).toBe(2)
    })
})

describe('buying from another player', () => {
    it('is their choice, at the price offered', () => {
        const table = openTable([British, Russian])
        const [me, other] = seats(table)
        table.edit((state) => {
            state.getPlayerState(other).hand = [42]
        })
        const ask = { kind: AskKind.Card, playerId: other, cardId: 42, rupees: 1 }
        table.act(me, { type: ActionType.AskPlayer, ask })
        table.act(other, { type: ActionType.AnswerPlayer, agreed: false })
        expect(table.state.turn.actionsLeft).toBe(2)
        expect(() => table.act(me, { type: ActionType.AskPlayer, ask })).toThrow(/refused/)
        table.act(me, { type: ActionType.AskPlayer, ask: { ...ask, rupees: 3 } })
        table.act(other, { type: ActionType.AnswerPlayer, agreed: true })
        const state = table.hydrated
        expect(state.getPlayerState(me).hand).toEqual([42])
        expect(state.getPlayerState(other).rupees).toBe(7)
        expect(state.turn.actionsLeft).toBe(1)
    })
})

describe('a counter offer', () => {
    it('sells the card at once to the player who accepts it, later in the turn as well', () => {
        const table = openTable([British, Russian])
        const [me, other] = seats(table)
        table.edit((state) => {
            state.getPlayerState(other).hand = [42]
        })
        const ask = { kind: AskKind.Card, playerId: other, cardId: 42, rupees: 1 }
        table.act(me, { type: ActionType.AskPlayer, ask })
        expect(() =>
            table.act(other, { type: ActionType.AnswerPlayer, agreed: false, asking: 1 })
        ).toThrow(/already/)
        table.act(other, { type: ActionType.AnswerPlayer, agreed: false, asking: 3 })
        table.act(me, { type: ActionType.AskPlayer, ask: { ...ask, rupees: 2 } })
        table.act(other, { type: ActionType.AnswerPlayer, agreed: false })
        const dearer = { ...ask, rupees: 4 }
        expect(() => table.act(me, { type: ActionType.AskPlayer, ask: dearer })).toThrow(/less/)
        table.act(me, { type: ActionType.AskPlayer, ask: { ...ask, rupees: 3 } })
        const state = table.hydrated
        expect(state.activePlayerIds).toEqual([me])
        expect(state.getPlayerState(me).hand).toEqual([42])
        expect(state.getPlayerState(me).rupees).toBe(1)
        expect(state.getPlayerState(other).rupees).toBe(7)
        expect(state.turn.actionsLeft).toBe(1)
        expect(state.turn.offers).toEqual([])
    })

    it('is gone once declined, though the card can be asked for again', () => {
        const table = openTable([British, Russian])
        const [me, other] = seats(table)
        table.edit((state) => {
            state.getPlayerState(other).hand = [42]
        })
        const ask = { kind: AskKind.Card, playerId: other, cardId: 42, rupees: 1 }
        const offer = { ...ask, rupees: 3 }
        table.act(me, { type: ActionType.AskPlayer, ask })
        table.act(other, { type: ActionType.AnswerPlayer, agreed: false, asking: 3 })
        expect(() => table.act(me, { type: ActionType.DeclineOffer, ask })).toThrow(/no such offer/)
        table.act(me, { type: ActionType.DeclineOffer, ask: offer })
        expect(table.state.turn.offers).toEqual([])
        expect(table.state.turn.actionsLeft).toBe(2)
        table.act(me, { type: ActionType.AskPlayer, ask: offer })
        expect(table.state.activePlayerIds).toEqual([other])
    })

    it('may come down in answer to a lower price, but never go up', () => {
        const table = openTable([British, Russian])
        const [me, other] = seats(table)
        table.edit((state) => {
            state.getPlayerState(other).hand = [42]
        })
        const ask = { kind: AskKind.Card, playerId: other, cardId: 42, rupees: 0 }
        const counter = (asking: number) => () =>
            table.act(other, { type: ActionType.AnswerPlayer, agreed: false, asking })
        table.act(me, { type: ActionType.AskPlayer, ask })
        expect(counter(5)).toThrow(/that many rupees/)
        counter(3)()
        table.act(me, { type: ActionType.AskPlayer, ask: { ...ask, rupees: 1 } })
        expect(counter(4)).toThrow(/that or less/)
        expect(counter(3)).toThrow(/that or less/)
        counter(2)()
        expect(table.state.turn.offers).toEqual([{ ...ask, rupees: 2 }])
    })

    it('settles the toll of a region, below a rupee a tribe', () => {
        const table = openTable([British, Russian])
        const [me, other] = seats(table)
        table.edit((state) => {
            state.getPlayerState(me).hand = [27]
            state.addTribes(Region.Herat, other, 3)
        })
        const ask = { kind: AskKind.Toll, playerId: other, region: Region.Herat, rupees: 0 }
        table.act(me, { type: ActionType.AskPlayer, ask })
        expect(() =>
            table.act(other, { type: ActionType.AnswerPlayer, agreed: false, asking: 3 })
        ).toThrow(/without an agreement/)
        table.act(other, { type: ActionType.AnswerPlayer, agreed: false, asking: 2 })
        table.act(me, { type: ActionType.AskPlayer, ask: { ...ask, rupees: 2 } })
        expect(table.state.turn.actionsLeft).toBe(2)
        table.act(me, { type: ActionType.PlayCard, cardId: 27, side: Side.Left })
        expect(table.hydrated.getPlayerState(other).rupees).toBe(6)
    })
})

describe('the two actions of a turn', () => {
    // Nothing to buy, play or discard, so that only the tableau can act.
    function stranded(...tableau: number[]) {
        const table = openTable([British, Russian], { regime: Mode.Military })
        const [me] = seats(table)
        table.edit((state) => {
            lay(state, me, ...tableau)
            state.turn.paid = state.market.flat().flatMap((card) => (card ? [card.cardId] : []))
        })
        const endTurn = () => table.act(me, { type: ActionType.EndTurn })
        return { table, me, endTurn }
    }

    it('have to be taken with a special action when nothing else is left', () => {
        const { table, me, endTurn } = stranded(68)
        expect(endTurn).toThrow(/two actions/)
        table.act(me, { type: ActionType.Commerce, cardId: 68, takings: [] })
        endTurn()
    })

    it('are not due from a card that has nothing to act on', () => {
        const { table, me, endTurn } = stranded(69)
        expect(endTurn).toThrow(/two actions/)
        table.edit((state) => (state.getPlayerState(me).rupees = 0))
        endTurn()
    })

    it('leave out a bribe with no spy to carry it', () => {
        const { table, me } = stranded()
        const [, other] = seats(table)
        const briber = CARDS.find(({ actions }) => actions.includes(SpecialAction.Bribe))
        assert(briber, 'Some card bribes')
        table.edit((state) => {
            lay(state, me, briber.id)
            lay(state, other, 25)
        })
        const problem = () => cardActionProblem(table.hydrated, me, briber.id, SpecialAction.Bribe)
        expect(problem()).toMatch(/no spy on another/)
        table.edit((state) => spy(state, me, 25))
        expect(problem()).toBeUndefined()
    })

    it('count those that are free under the regime', () => {
        const table = openTable([British, Russian], { regime: Mode.Economic })
        const [me] = seats(table)
        table.edit((state) => lay(state, me, 68))
        table.act(me, { type: ActionType.Commerce, cardId: 68, takings: [] })
        expect(() => table.act(me, { type: ActionType.EndTurn })).toThrow(/two actions/)
        table.act(me, { type: ActionType.BuyCard, cardId: 2 })
        expect(table.state.turn.actionsLeft).toBe(1)
        table.act(me, { type: ActionType.EndTurn })
    })
})

describe('the end of a turn', () => {
    it('drops Patriots from the free column and leaves their rupees behind', () => {
        const table = openTable([British, Russian], {
            market: [
                [32, 4, 5, 11, 13, 14],
                [16, 22, 23, 24, 25, 26]
            ]
        })
        const [me, other] = seats(table)
        table.edit((state) => {
            state.turn.actionsLeft = 0
            state.turn.taken = 2
            const slot = slotOf(state.market, 32)
            assert(slot, 'The card is on offer')
            slot.card.rupees = 3
        })
        table.act(me, { type: ActionType.EndTurn })
        const state = table.hydrated
        expect(state.discards).toContain(32)
        expect(rupeesOn(table, 4)).toBe(3)
        expect(state.market.flat().every((card) => card !== null)).toBe(true)
        expect(table.state.activePlayerIds).toEqual([other])
        expect(table.lastAction().revealsInfo).toBe(true)
    })

    it('cuts a tableau back to its size', () => {
        const table = openTable([British, Russian])
        const [me] = seats(table)
        table.edit((state) => {
            lay(state, me, 25, 26, 27, 28, 58)
            state.turn.actionsLeft = 0
            state.turn.taken = 2
        })
        table.act(me, { type: ActionType.EndTurn })
        expect(table.state.tasks[0]?.kind).toBe(TaskKind.Trim)
        table.act(me, { type: ActionType.TrimTableau, cardId: 58 })
        table.act(me, { type: ActionType.TrimTableau, cardId: 25 })
        expect(table.state.tasks).toEqual([])
        expect(table.hydrated.getPlayerState(me).tableau).toHaveLength(3)
    })
})
