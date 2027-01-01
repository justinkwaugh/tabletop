import { assertExists } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { WineBarrelCapacity } from '../data/components.js'
import { ActionType } from '../definition/actions.js'
import { RegionIds } from '../data/regionTiles.js'
import { MachineState } from '../definition/states.js'
import { atWillWindow, mandateWindow, writsOverLimit } from '../model/atWill.js'
import { queueFollowUp } from '../model/followUps.js'
import { boardableVessels } from '../model/media.js'
import { conservationBreaks } from '../model/conservation.js'
import type { HydratedFeudumGameState } from '../model/gameState.js'
import type { WritId } from '../data/writs.js'
import { placeMarker } from '../model/locationControl.js'
import { immunityKey, moveConcealedSeal } from '../model/seals.js'
import {
    alternativeOf,
    AnyTime,
    Charter,
    Charters,
    giveTile,
    MidCardStates,
    ShillingMandate,
    tableInWindow,
    tableMidCard,
    type MidCardName,
    VesselMandate,
    Weapon,
    WindowStates,
    type WindowName
} from '../testing/atWill.js'
import {
    Battlefield,
    buildFeudum,
    conquer,
    holdWrit,
    PawnOf,
    tableAtCombat
} from '../testing/combat.js'
import {
    setPawns,
    tableAtGuild,
    setMaster,
    setMarket,
    setCarts,
    StandingSpace
} from '../testing/guilds.js'
import { giveGood, giveSeal, setUp, spaceOfKind, tableImproving } from '../testing/improving.js'
import { canonicalOf } from '../testing/state.js'
import { tableAtPlayingCards, type Table, drawnWrits } from '../testing/table.js'
import { placeVesselOffers } from './placeVessel.js'
import { reclaimImmunitySealOffers } from './reclaimImmunitySeal.js'
import { reasonDiscardWritRefused } from './discardWrit.js'
import { spendRegionTileOffers } from './spendRegionTile.js'
import { keepWritsOffer } from './keepWrits.js'
import { nourishOffer } from './nourish.js'
import { cardTurnSeat } from '../model/turns.js'
import { locationKindOf } from '../model/locationDiscs.js'
import { giveVessel } from '../testing/move.js'

const Windows: readonly WindowName[] = [
    'before a card',
    'hand selection',
    'nourishing',
    'writ limit'
]

const NOT_YOUR_TURN = "It isn't your turn."

const OtherMandate: WritId = 'writ.mandate.4'

/** R-4.10.1 The preselected feeding is always legal. */
function feedingOf(table: Table, playerId: string) {
    return nourishOffer(table.hydrated(), playerId)?.preselected ?? { wineFed: [], unfed: [] }
}

const FourWrits = [ShillingMandate, Charter, VesselMandate, Charters[1]]

function equipForEveryAtWill(
    state: HydratedFeudumGameState,
    playerId: string,
    writs: readonly WritId[] = FourWrits
): void {
    const player = state.getPlayerState(playerId)
    for (const writId of writs) {
        holdWrit(state, playerId, writId)
    }
    giveGood(state, playerId, 'food')
    giveSeal(state, playerId)
    giveTile(state, playerId)
    state.supply.vessels.ship -= 1
    player.vessels.ship += 1
    setPawns(state, playerId, ['knight'])
    const ruler = state.turnManager.turnOrder.find((seat) => seat !== playerId)
    assertExists(ruler, 'The table seats another player')
    buildFeudum(state, ruler)
    placeMarker(state, playerId, Battlefield)
    moveConcealedSeal(
        state,
        { kind: 'pile' },
        { kind: 'immunity', spaceId: Battlefield, role: 'serf' }
    )
}

const EveryWindowAction = [
    ActionType.PlayMandate,
    ActionType.SpendRegionTile,
    ActionType.ReclaimImmunitySeal
]

describe('R-4.4-H1 the at-will windows', () => {
    it.each(Windows)('offers every at-will action to the seat asked: %s', (name) => {
        const { table, playerId } = tableInWindow(name, equipForEveryAtWill)
        const offered = table.offered(playerId)
        for (const type of EveryWindowAction) {
            expect(offered).toContain(type)
        }
        const other = table.order.find((seat) => seat !== playerId)
        assertExists(other, 'The table seats another player')
        if (name === 'hand selection') {
            expect(atWillWindow(table.hydrated(), other)).toBe('hand-selection')
            table.send(other, {
                type: ActionType.FinaliseHand,
                revealsInfo: true,
                cards: ['move', 'tax', 'guild', 'explore']
            })
        }
        if (name === 'nourishing') {
            expect(atWillWindow(table.hydrated(), other)).toBe('nourishing')
            table.send(other, { type: ActionType.Nourish, ...feedingOf(table, other) })
        }
        expect(atWillWindow(table.hydrated(), other)).toBeUndefined()
        for (const type of EveryWindowAction) {
            expect(table.offered(other)).not.toContain(type)
        }
    })

    it.each([
        ['before a card', true],
        ['hand selection', false],
        ['nourishing', false],
        ['writ limit', true]
    ] as const)('R-4.2.2, R-4.2-H3 a vessel is placed on the own turn only: %s', (name, own) => {
        const { table, playerId } = tableInWindow(name, equipForEveryAtWill)
        const type = ActionType.PlaceVessel
        if (own) {
            expect(table.offered(playerId)).toContain(type)
        } else {
            expect(table.offered(playerId)).not.toContain(type)
            expect(
                table.refusal(playerId, {
                    type: ActionType.PlaceVessel,
                    vesselType: 'ship',
                    pawn: 1
                })
            ).toBe('You place a vessel only on your own turn.')
            expect(() => table.send(playerId, { type, vesselType: 'ship', pawn: 1 })).toThrow(
                'You place a vessel only on your own turn.'
            )
        }
    })

    it.each(Windows)('each action keeps the seat in its state and asks it again: %s', (name) => {
        const { table, playerId } = tableInWindow(name, equipForEveryAtWill)
        const [tileId] = table.seat(playerId).regionTiles
        const moves: (Record<string, unknown> & { type: ActionType })[] = [
            { type: ActionType.SpendRegionTile, tileId, good: 'iron' },
            { type: ActionType.ReclaimImmunitySeal, spaceId: Battlefield, role: 'serf' },
            {
                type: ActionType.PlayMandate,
                writId: ShillingMandate,
                alternative: alternativeOf(ShillingMandate, 1)
            },
            { type: ActionType.DiscardWrit, writId: VesselMandate, ...AnyTime }
        ]
        for (const move of moves) {
            const handCount = table.seat(playerId).handCount
            const before = table.hydrated().turnManager.turnOrder
            table.send(playerId, move)
            const state = table.hydrated()
            if (name === 'writ limit' && !writsOverLimit(state, playerId)) {
                expect(state.machineState).toBe(MachineState.PlayingCards)
                break
            }
            expect(state.machineState).toBe(WindowStates[name])
            expect(table.asked).toBe(playerId)
            expect(table.seat(playerId).handCount).toBe(handCount)
            expect(state.turnManager.turnOrder).toEqual(before)
        }
    })

    it('R-3.2-H2 an at-will action costs the turn player no card and no step', () => {
        const { table, playerId } = tableInWindow('before a card', equipForEveryAtWill)
        const turn = { ...table.hydrated().flow.turn }
        table.send(playerId, { type: ActionType.DiscardWrit, writId: VesselMandate, ...AnyTime })
        expect(table.hydrated().flow.turn).toEqual(turn)
        expect(table.seat(playerId).played).toEqual([])
    })

    it('R-3.1-H1 a seat yet to finalise acts at will, then still finalises', () => {
        const { table, playerId } = tableInWindow('hand selection', equipForEveryAtWill)
        table.send(playerId, { type: ActionType.DiscardWrit, writId: VesselMandate, ...AnyTime })
        expect(table.state.activePlayerIds).toContain(playerId)
        expect(table.offered(playerId)).toContain(ActionType.FinaliseHand)
        expect(table.hydrated().flow.selection?.finalised).not.toContain(playerId)
    })

    it('R-4.10-H4 in nourishing, every seat pending is asked at once, and leaves the window as it feeds', () => {
        const { table, playerId } = tableInWindow('nourishing', equipForEveryAtWill)
        const next = table.order[1]
        expect(table.state.activePlayerIds).toEqual(table.order)
        expect(atWillWindow(table.hydrated(), next)).toBe('nourishing')
        expect(atWillWindow(table.hydrated(), playerId)).toBe('nourishing')

        table.send(next, { type: ActionType.Nourish, ...feedingOf(table, next) })

        expect(table.state.activePlayerIds).not.toContain(next)
        expect(atWillWindow(table.hydrated(), next)).toBeUndefined()
        expect(atWillWindow(table.hydrated(), playerId)).toBe('nourishing')
    })

    it('R-4.4-H1 no window while the turn player waits on a defender; R-4.4-H5 a discard is taken', () => {
        const combat = tableAtCombat()
        const { table, attackerId, defenderId } = combat
        setUp(table, (state) => {
            buildFeudum(state, defenderId)
            holdWrit(state, attackerId, ShillingMandate)
            holdWrit(state, defenderId, VesselMandate)
        })
        conquer(combat, PawnOf(defenderId))
        const state = table.hydrated()
        expect(state.machineState).toBe(MachineState.AwaitingDefence)
        expect(atWillWindow(state, attackerId)).toBeUndefined()
        expect(atWillWindow(state, defenderId)).toBeUndefined()
        expect(table.offered(defenderId)).not.toContain(ActionType.PlayMandate)
        expect(reasonDiscardWritRefused(state, defenderId, VesselMandate)).toBeUndefined()
        table.send(defenderId, { type: ActionType.DiscardWrit, writId: VesselMandate, ...AnyTime })
        expect(table.hydrated().machineState).toBe(MachineState.AwaitingDefence)
        expect(table.asked).toBe(defenderId)
    })
})

const MidCard: readonly MidCardName[] = [
    'keeping a draw',
    'placing a disc',
    'inspecting a harvest',
    'committing an attack'
]

const EveryAtWill = [...EveryWindowAction, ActionType.PlaceVessel]

/** R-4.4.4 Three writs, so no writ limit opens on the way. */
function equipMidCard(state: HydratedFeudumGameState, playerId: string): void {
    equipForEveryAtWill(state, playerId, FourWrits.slice(0, 3))
}

describe('R-4.4-H1, R-4.2-H3 part-way through the seat’s own card', () => {
    it.each(MidCard)(
        'offers every at-will action, a vessel included, to the turn seat: %s',
        (name) => {
            const { table, playerId } = tableMidCard(name, equipMidCard)
            expect(table.hydrated().machineState).toBe(MidCardStates[name])
            expect(atWillWindow(table.hydrated(), playerId)).toBe('mid-card')
            const offered = table.offered(playerId)
            for (const type of EveryAtWill) {
                expect(offered).toContain(type)
            }
            const other = table.order.find((seat) => seat !== playerId)
            assertExists(other, 'The table seats another player')
            expect(atWillWindow(table.hydrated(), other)).toBeUndefined()
            for (const type of EveryAtWill) {
                expect(table.offered(other)).not.toContain(type)
            }
        }
    )

    it.each(MidCard)(
        'each action leaves the card where it was, asking the seat again: %s',
        (name) => {
            const { table, playerId } = tableMidCard(name, equipMidCard)
            const [tileId] = table.seat(playerId).regionTiles
            const pending = table.hydrated().flow.turn?.followUps
            const moves: (Record<string, unknown> & { type: ActionType })[] = [
                { type: ActionType.SpendRegionTile, tileId, good: 'iron' },
                { type: ActionType.ReclaimImmunitySeal, spaceId: Battlefield, role: 'serf' },
                {
                    type: ActionType.PlayMandate,
                    writId: ShillingMandate,
                    alternative: alternativeOf(ShillingMandate, 1)
                },
                { type: ActionType.PlaceVessel, vesselType: 'ship', pawn: 1 }
            ]
            for (const move of moves) {
                table.send(playerId, move)
                const state = table.hydrated()
                expect(state.machineState).toBe(MidCardStates[name])
                expect(table.asked).toBe(playerId)
                expect(state.flow.turn?.followUps).toEqual(pending)
            }
            expect(conservationBreaks(canonicalOf(table.hydrated()))).toEqual([])
        }
    )

    it('R-4.4-H1 the commit still follows: a mandate played before it, then the attack', () => {
        const { table, playerId } = tableMidCard('committing an attack', equipMidCard)
        table.send(playerId, {
            type: ActionType.PlayMandate,
            writId: ShillingMandate,
            alternative: alternativeOf(ShillingMandate, 1)
        })
        expect(table.offered(playerId)).toContain(ActionType.CommitAttack)
        table.send(playerId, { type: ActionType.CommitAttack, saltpeter: 0, weapons: [] })
        expect(table.hydrated().flow.combat).toBeUndefined()
    })
})

describe('R-4.4-H1 still refused: while another seat decides', () => {
    it('R-3.14-H1 neither the attacker nor the defender acts at will while the defender answers', () => {
        const combat = tableAtCombat()
        const { table, attackerId, defenderId } = combat
        setUp(table, (state) => {
            equipForEveryAtWill(state, attackerId)
            holdWrit(state, defenderId, OtherMandate)
        })
        conquer(combat, PawnOf(defenderId))
        const state = table.hydrated()
        expect(state.machineState).toBe(MachineState.AwaitingDefence)
        expect(atWillWindow(state, attackerId)).toBeUndefined()
        expect(atWillWindow(state, defenderId)).toBeUndefined()
        expect(table.offered(attackerId)).toEqual([ActionType.DiscardWrit])
        expect(table.offered(defenderId)).not.toContain(ActionType.PlayMandate)
        expect(
            table.refusal(defenderId, {
                type: ActionType.PlayMandate,
                writId: OtherMandate,
                alternative: alternativeOf(OtherMandate, 1)
            })
        ).toBe(NOT_YOUR_TURN)
        expect(
            table.refusal(attackerId, {
                type: ActionType.PlayMandate,
                writId: ShillingMandate,
                alternative: alternativeOf(ShillingMandate, 1)
            })
        ).toBe(NOT_YOUR_TURN)
    })

    it('R-4.4-H9 the turn seat waits while another seat discards down', () => {
        const { table, playerId } = tableInWindow('before a card', (state, seat) => {
            giveTile(state, seat)
            state.supply.vessels.ship -= 1
            state.getPlayerState(seat).vessels.ship += 1
        })
        const other = table.order[1]
        table.moveTo((state) => {
            for (const writId of [Charters[0], Charters[1], Charters[2], Weapon]) {
                holdWrit(state, other, writId)
            }
            return MachineState.DiscardingWrits
        })
        expect(table.asked).toBe(other)
        expect(atWillWindow(table.hydrated(), playerId)).toBeUndefined()
        expect(table.offered(playerId)).toEqual([])
    })
})

describe('R-4.4-H1 a mandate off the seat’s turn, where play waits on it alone', () => {
    /** R-4.4-H9 The next seat holds 4 writs, one a mandate it can pay for, when the turn's card ends. */
    function overLimitOffTurn(followUp: boolean) {
        const { table, playerId } = tableInWindow('before a card')
        const other = table.order[1]
        table.moveTo((state) => {
            for (const writId of [Charters[0], Charters[1], Charters[2], ShillingMandate]) {
                holdWrit(state, other, writId)
            }
            giveGood(state, other, 'food')
            giveTile(state, other)
            if (followUp) {
                state.voyageTrack[playerId] = 'track.voyage.1'
                queueFollowUp(state, { kind: 'voyage' })
            }
            return MachineState.DiscardingWrits
        })
        return { table, playerId, other }
    }

    it('R-4.4-H9 a seat over the limit off its turn may play a mandate instead of discarding', () => {
        const { table, playerId, other } = overLimitOffTurn(false)
        expect(table.asked).toBe(other)
        expect(atWillWindow(table.hydrated(), other)).toBeUndefined()
        expect(mandateWindow(table.hydrated(), other)).toBe('off-turn')
        expect(table.offered(other)).toEqual([ActionType.PlayMandate, ActionType.DiscardWrit])

        table.send(other, {
            type: ActionType.PlayMandate,
            writId: ShillingMandate,
            alternative: alternativeOf(ShillingMandate, 1)
        })

        expect(table.seat(other).writCount).toBe(3)
        expect(table.hydrated().machineState).toBe(MachineState.PlayingCards)
        expect(cardTurnSeat(table.hydrated())).not.toBe(playerId)
    })

    it('R-4.3-H3 off its turn, a mandate whose food falls short pays with its own tile', () => {
        const { table, other } = overLimitOffTurn(false)
        table.moveTo((state) => {
            const { goods } = state.getPlayerState(other)
            giveGood(state, other, 'food', -goods.food)
            return MachineState.DiscardingWrits
        })
        const [tileId] = table.seat(other).regionTiles
        assertExists(tileId, 'The seat holds a tile')
        const input = { writId: ShillingMandate, alternative: alternativeOf(ShillingMandate, 1) }
        expect(table.refusal(other, { type: ActionType.PlayMandate, ...input })).toBe(
            "You can't turn in food."
        )
        const { shillings } = table.seat(other)

        table.send(other, {
            type: ActionType.PlayMandate,
            ...input,
            wildTiles: [{ tileId, good: 'food' }]
        })

        const state = table.hydrated()
        expect(state.tilesOutOfGame).toContain(tileId)
        expect(state.getPlayerState(other).regionTiles).not.toContain(tileId)
        expect(state.getPlayerState(other).goods.food).toBe(0)
        expect(state.getPlayerState(other).shillings).toBe(shillings + 3)
        expect(conservationBreaks(canonicalOf(state))).toEqual([])
        expect(state.getPlayerState(other).writCount).toBe(3)
        expect(state.machineState).toBe(MachineState.PlayingCards)
    })

    function refusedAtWill(table: Table, seat: string): void {
        const [tileId] = table.seat(seat).regionTiles
        assertExists(tileId, 'The seat holds a tile')
        expect(table.seat(seat).vessels.ship).toBeGreaterThan(0)
        expect(
            table.hydrated().requireVault().immunitySeals[immunityKey(Battlefield, 'serf')]
        ).toBeDefined()
        expect(reclaimImmunitySealOffers(table.hydrated(), seat)).toEqual([])
        expect(spendRegionTileOffers(table.hydrated(), seat)).toEqual([])
        expect(placeVesselOffers(table.hydrated(), seat)).toEqual([])
        for (const action of [
            { type: ActionType.SpendRegionTile, tileId, good: 'iron' },
            { type: ActionType.PlaceVessel, vesselType: 'ship', pawn: 1 },
            { type: ActionType.ReclaimImmunitySeal, spaceId: Battlefield, role: 'serf' }
        ] as const) {
            expect(table.refusal(seat, action), action.type).toBe(NOT_YOUR_TURN)
        }
    }

    it('R-4.4-H1 off its turn: no tile, vessel or seal, only a mandate', () => {
        const { table, playerId } = tableInWindow('before a card')
        const other = table.order[1]
        table.moveTo((state) => {
            equipForEveryAtWill(state, other, [
                Charters[0],
                Charters[1],
                Charters[2],
                ShillingMandate
            ])
            return MachineState.DiscardingWrits
        })
        expect(table.asked).toBe(other)
        expect(cardTurnSeat(table.hydrated())).toBe(playerId)
        expect(table.offered(other)).toEqual([ActionType.PlayMandate, ActionType.DiscardWrit])
        refusedAtWill(table, other)
    })

    it('R-4.4-H1 not while the turn seat still has its card to decide: a discard only', () => {
        const { table, other } = overLimitOffTurn(true)
        expect(table.asked).toBe(other)
        expect(mandateWindow(table.hydrated(), other)).toBeUndefined()
        expect(table.offered(other)).toEqual([ActionType.DiscardWrit])
        expect(
            table.refusal(other, {
                type: ActionType.PlayMandate,
                writId: ShillingMandate,
                alternative: alternativeOf(ShillingMandate, 1)
            })
        ).toBe(NOT_YOUR_TURN)
    })

    it('R-3.14.2 a seat asked for Royal Immunity may play a mandate, then still answers', () => {
        const { table, playerId } = tableInWindow('before a card')
        const other = table.order[1]
        table.moveTo((state) => {
            holdWrit(state, other, ShillingMandate)
            giveGood(state, other, 'food')
            giveGood(state, other, 'food')
            state.flow.starve = { targetPlayerId: other, spaceId: Battlefield, role: 'serf' }
            return MachineState.AwaitingImmunity
        })
        expect(table.asked).toBe(other)
        expect(mandateWindow(table.hydrated(), other)).toBe('off-turn')
        expect(mandateWindow(table.hydrated(), playerId)).toBeUndefined()
        expect(table.offered(other)).toEqual([
            ActionType.AnswerStarve,
            ActionType.PlayMandate,
            ActionType.DiscardWrit
        ])
        expect(table.offered(playerId)).toEqual([])

        table.send(other, {
            type: ActionType.PlayMandate,
            writId: ShillingMandate,
            alternative: alternativeOf(ShillingMandate, 1)
        })

        expect(table.hydrated().machineState).toBe(MachineState.AwaitingImmunity)
        expect(table.asked).toBe(other)
        expect(table.offered(other)).toContain(ActionType.AnswerStarve)
    })

    it('R-3.14.2 asked for Royal Immunity with a tile, a vessel and a seal: only its answer, a mandate or a discard', () => {
        const { table, playerId } = tableInWindow('before a card')
        const other = table.order[1]
        table.moveTo((state) => {
            equipForEveryAtWill(state, other, [ShillingMandate])
            state.flow.starve = { targetPlayerId: other, spaceId: Battlefield, role: 'serf' }
            return MachineState.AwaitingImmunity
        })
        expect(table.asked).toBe(other)
        expect(cardTurnSeat(table.hydrated())).toBe(playerId)
        expect(table.offered(other)).toEqual([
            ActionType.AnswerStarve,
            ActionType.PlayMandate,
            ActionType.DiscardWrit
        ])
        refusedAtWill(table, other)
    })
})

describe('R-4.4.4 the writ limit', () => {
    it('R-4.4.4 stays until 3, spending not counting; a mandate counts', () => {
        const { table, playerId } = tableInWindow('writ limit', (state, seat) => {
            holdWrit(state, seat, Charters[0])
            holdWrit(state, seat, Charters[1])
            holdWrit(state, seat, ShillingMandate)
            holdWrit(state, seat, VesselMandate)
            holdWrit(state, seat, Charters[2])
            giveSeal(state, seat)
            giveGood(state, seat, 'food')
        })
        table.send(playerId, { type: ActionType.DiscardWrit, writId: Charters[1], ...AnyTime })
        expect(table.hydrated().machineState).toBe(MachineState.DiscardingWrits)
        expect(table.asked).toBe(playerId)
        table.send(playerId, {
            type: ActionType.PlayMandate,
            writId: ShillingMandate,
            alternative: alternativeOf(ShillingMandate, 1)
        })
        const state = table.hydrated()
        expect(state.machineState).toBe(MachineState.PlayingCards)
        expect(cardTurnSeat(state)).not.toBe(playerId)
    })
})

describe('R-4.4-H1 weapons', () => {
    it('are not offered and not played at will', () => {
        const { table, playerId } = tableInWindow('before a card', (state, seat) => {
            holdWrit(state, seat, Weapon)
        })
        expect(table.offered(playerId)).not.toContain(ActionType.PlayMandate)
        expect(() =>
            table.send(playerId, {
                type: ActionType.PlayMandate,
                writId: Weapon,
                alternative: alternativeOf(Weapon, 1)
            })
        ).toThrow(`${Weapon} has no at-will effect`)
    })
})

describe('SpendRegionTile', () => {
    const atTile = (edit?: (state: HydratedFeudumGameState, seat: string) => void) => {
        const { table, playerId } = tableInWindow('before a card', (state, seat) => {
            giveTile(state, seat)
            edit?.(state, seat)
        })
        const [tileId] = table.seat(playerId).regionTiles
        return { table, playerId, tileId }
    }

    it('R-4.3.3 the tile leaves the game for the chosen good; not a barrier', () => {
        const { table, playerId, tileId } = atTile()
        const before = table.seat(playerId).goods.wood
        const haversack = table.hydrated().supply.haversack.wood

        const [action] = table.send(playerId, {
            type: ActionType.SpendRegionTile,
            tileId,
            good: 'wood'
        })

        const state = table.hydrated()
        const player = state.getPlayerState(playerId)
        expect(player.regionTiles).toEqual([])
        expect(state.tilesOutOfGame).toContain(tileId)
        expect(player.goods.wood).toBe(before + 1)
        expect(state.supply.haversack.wood).toBe(haversack - 1)
        expect(action.revealsInfo).toBeFalsy()
        expect(state.machineState).toBe(MachineState.PlayingCards)
        expect(table.asked).toBe(playerId)
        expect(conservationBreaks(canonicalOf(table.hydrated()))).toEqual([])
    })

    it('R-4.3.3 is refused out of turn and for a tile not held', () => {
        const { table, playerId, tileId } = atTile()
        const other = table.order[1]
        expect(
            table.refusal(other, {
                type: ActionType.SpendRegionTile,
                tileId,
                good: 'iron'
            })
        ).toBe(NOT_YOUR_TURN)
        const notHeld = RegionIds.flatMap((id) => table.hydrated().regionStacks[id])[0]
        expect(
            table.refusal(playerId, {
                type: ActionType.SpendRegionTile,
                tileId: notHeld,
                good: 'iron'
            })
        ).toBe("You don't hold that tile.")
        expect(() =>
            table.send(playerId, {
                type: ActionType.SpendRegionTile,
                tileId: notHeld,
                good: 'iron'
            })
        ).toThrow("You don't hold that tile.")
    })

    it('R-4.3-H2 is refused for a good the haversack has run out of', () => {
        const { table, playerId, tileId } = atTile((state, seat) => {
            giveGood(state, seat, 'iron', state.supply.haversack.iron)
        })
        expect(
            table.refusal(playerId, {
                type: ActionType.SpendRegionTile,
                tileId,
                good: 'iron'
            })
        ).toBe('The haversack holds no iron.')
        expect(spendRegionTileOffers(table.hydrated(), playerId)[0]?.goods).not.toContain('iron')
    })

    it('R-4.10.2, R-4.10-H1 a sulfur may go straight into the barrel', () => {
        const { table, playerId, tileId } = atTile()
        const seat = table.seat(playerId)
        const { sulfur } = seat.goods
        const [action] = table.send(playerId, {
            type: ActionType.SpendRegionTile,
            tileId,
            good: 'sulfur',
            sulfurToBarrel: true
        })
        const after = table.seat(playerId)
        expect(after.barrel).toBe(seat.barrel + 1)
        expect(after.goods.sulfur).toBe(sulfur)
        expect(action).toMatchObject({ sulfurToBarrel: true })
        expect(conservationBreaks(canonicalOf(table.hydrated()))).toEqual([])
    })

    it('R-4.10.2 only sulfur goes in the barrel, and only while it has room', () => {
        const { table, playerId, tileId } = atTile()
        expect(
            table.refusal(playerId, {
                type: ActionType.SpendRegionTile,
                tileId,
                good: 'iron',
                sulfurToBarrel: true
            })
        ).toBe('Only sulfur goes in your barrel.')
        const full = atTile((state, seat) => {
            state.supply.haversack.sulfur -= WineBarrelCapacity
            state.getPlayerState(seat).barrel = WineBarrelCapacity
        })
        expect(
            full.table.refusal(full.playerId, {
                type: ActionType.SpendRegionTile,
                tileId: full.tileId,
                good: 'sulfur',
                sulfurToBarrel: true
            })
        ).toBe('Your barrel is full.')
        expect(spendRegionTileOffers(full.table.hydrated(), full.playerId)[0]?.sulfurToBarrel).toBe(
            false
        )
    })

    it('R-4.3.3 is not offered without a tile', () => {
        const { table, playerId } = tableInWindow('before a card')
        expect(table.offered(playerId)).not.toContain(ActionType.SpendRegionTile)
        expect(spendRegionTileOffers(table.hydrated(), playerId)).toEqual([])
    })
})

describe('R-4.3-H3 a tile spent first covers a payment that takes no tiles', () => {
    it('Improve: a wood from a tile pays for the farm', () => {
        const { table, playerId, spaceId } = tableImproving('outpost')
        setUp(table, (state) => {
            const { goods } = state.getPlayerState(playerId)
            state.supply.haversack.wood += goods.wood
            goods.wood = 0
            giveTile(state, playerId)
        })
        const [tileId] = table.seat(playerId).regionTiles
        const improve = { type: ActionType.Improve, spaceId, discId: 'disc.double.1' }
        expect(() => table.send(playerId, improve)).toThrow()
        table.send(playerId, { type: ActionType.SpendRegionTile, tileId, good: 'wood' })
        table.send(playerId, improve)
        expect(locationKindOf(table.hydrated().spaces[spaceId].location)).toBe('farm')
    })

    it('R-3.9.3 Tend Landscape: a wood from a tile pays for the landscape', () => {
        const table = tableAtPlayingCards(() => ({ cards: ['improve', 'move', 'tax', 'guild'] }))
        const playerId = table.asked
        const spaceId = spaceOfKind(table.hydrated(), 'farm')
        setUp(table, (state) => {
            placeMarker(state, table.order[1], spaceId)
            placeMarker(state, playerId, spaceId)
            state.recomputeRanks()
            const { goods } = state.getPlayerState(playerId)
            state.supply.haversack.wood += goods.wood
            goods.wood = 0
            giveTile(state, playerId)
            giveTile(state, playerId)
        })
        const [tended, spent] = table.seat(playerId).regionTiles
        const tend = { type: ActionType.TendLandscape, tileId: tended, spaceId, collect: false }
        expect(() => table.send(playerId, tend)).toThrow()
        table.send(playerId, { type: ActionType.SpendRegionTile, tileId: spent, good: 'wood' })
        table.send(playerId, tend)
        expect(table.seat(playerId).goods.wood).toBe(0)
        expect(table.seat(playerId).regionTiles).toEqual([])
    })

    it('R-3.16 Feast: a tile brings a sulfur into the barrel just before', () => {
        const { table, playerId, others } = tableAtGuild((state, seat, rest) => {
            setPawns(state, seat, ['knight'])
            setMaster(state, rest[0], 'merchant')
            setMarket(state, { iron: 2, wood: 3 })
            setCarts(state, { iron: 1 })
            giveTile(state, seat)
        })
        const [tileId] = table.seat(playerId).regionTiles
        const feast = {
            type: ActionType.Feast,
            spaceId: StandingSpace,
            opponentId: others[0],
            guildId: 'merchant',
            params: { goods: ['iron', 'wood', 'iron', 'wood'] }
        }
        expect(table.seat(playerId).barrel).toBe(0)
        expect(() => table.send(playerId, feast)).toThrow()
        table.send(playerId, {
            type: ActionType.SpendRegionTile,
            tileId,
            good: 'sulfur',
            sulfurToBarrel: true
        })
        expect(table.seat(playerId).barrel).toBe(1)
        table.send(playerId, feast)
        expect(table.seat(playerId).barrel).toBe(0)
        expect(table.seat(playerId).played.at(-1)).toMatchObject({ kind: 'guild', use: 'special' })
    })

    it('R-3.15.2 Déjà Vu: a saltpeter from a tile pays for the replay', () => {
        const table = tableAtPlayingCards(() => ({ cards: ['repeat', 'tax', 'guild', 'move'] }))
        const playerId = table.asked
        table.moveTo((state) => {
            const player = state.getPlayerState(playerId)
            state.supply.haversack.saltpeter += player.goods.saltpeter
            player.goods.saltpeter = 0
            player.played.push({ kind: 'explore', use: 'forfeited' })
            placeMarker(state, playerId, spaceOfKind(state, 'outpost'))
            giveTile(state, playerId)
            return MachineState.PlayingCards
        })
        const [tileId] = table.seat(playerId).regionTiles
        const replay = { type: ActionType.Explore, revealsInfo: true, asRepeat: 'deja-vu' }
        expect(() => table.send(playerId, replay)).toThrow()
        table.send(playerId, { type: ActionType.SpendRegionTile, tileId, good: 'saltpeter' })
        table.send(playerId, replay)
        expect(table.seat(playerId).goods.saltpeter).toBe(0)
    })
})

describe('R-4.3-H3 Shovels & Swords, asked with no window, takes its own tile', () => {
    function atKeep(iron: number) {
        const table = tableAtPlayingCards(() => ({ cards: ['explore', 'tax', 'guild'] }))
        const playerId = table.asked
        table.moveTo((state) => {
            const player = state.getPlayerState(playerId)
            state.supply.haversack.iron += player.goods.iron - iron
            player.goods.iron = iron
            placeMarker(state, playerId, spaceOfKind(state, 'outpost'))
            giveTile(state, playerId)
            state.recomputeRanks()
            return MachineState.PlayingCards
        })
        const [tileId] = table.seat(playerId).regionTiles
        table.send(playerId, { type: ActionType.Explore, revealsInfo: true })
        const drawn = drawnWrits(table.hydrated())
        assertExists(drawn, 'The explore drew writs')
        return { table, playerId, tileId, drawn }
    }

    it('offers Shovels with no iron while a tile can bring one, needing the tile', () => {
        const { table, playerId } = atKeep(0)
        expect(keepWritsOffer(table.hydrated(), playerId)?.shovelsAndSwords).toMatchObject({
            wildTileNeeded: true
        })
    })

    it('a tile brings the iron, which goes to the haversack; the second draw follows', () => {
        const { table, playerId, tileId, drawn } = atKeep(0)
        const haversack = table.hydrated().supply.haversack.iron
        table.send(playerId, {
            type: ActionType.KeepWrits,
            revealsInfo: true,
            keep: [drawn[0]],
            shovelsAndSwords: true,
            wildTiles: [{ tileId, good: 'iron' }]
        })
        const state = table.hydrated()
        const player = state.getPlayerState(playerId)
        expect(player.regionTiles).toEqual([])
        expect(state.tilesOutOfGame).toContain(tileId)
        expect(player.goods.iron).toBe(0)
        expect(state.supply.haversack.iron).toBe(haversack)
        expect(state.flow.writDraw?.source).toBe('shovels')
    })

    it('is refused with no iron and no tile named, and for a tile with no Shovels', () => {
        const { table, playerId, tileId, drawn } = atKeep(0)
        expect(() =>
            table.send(playerId, {
                type: ActionType.KeepWrits,
                revealsInfo: true,
                keep: [drawn[0]],
                shovelsAndSwords: true
            })
        ).toThrow()
        expect(() =>
            table.send(playerId, {
                type: ActionType.KeepWrits,
                keep: [drawn[0]],
                wildTiles: [{ tileId, good: 'iron' }]
            })
        ).toThrow('Only Shovels & Swords takes a tile here.')
    })

    it('R-4.3-H3 a stored keep with a tile while the iron was held still replays as before', () => {
        const { table, playerId, tileId, drawn } = atKeep(1)
        table.send(playerId, {
            type: ActionType.KeepWrits,
            revealsInfo: true,
            keep: [drawn[0]],
            shovelsAndSwords: true,
            wildTiles: [{ tileId, good: 'iron' }]
        })
        const state = table.hydrated()
        expect(state.tilesOutOfGame).toContain(tileId)
        expect(state.getPlayerState(playerId).goods.iron).toBe(1)
        expect(state.flow.writDraw?.source).toBe('shovels')
    })

    it('with an iron, needs no tile', () => {
        const { table, playerId } = atKeep(1)
        expect(keepWritsOffer(table.hydrated(), playerId)?.shovelsAndSwords).toMatchObject({
            wildTileNeeded: false
        })
    })
})

describe('PlaceVessel', () => {
    const atVessel = () =>
        tableInWindow('before a card', (state, seat) => {
            giveVessel(state, seat, 'ship')
            setPawns(state, seat, ['knight', 'farmer'])
        })

    it('R-4.2.2 goes under the seat’s pawn, free, the turn going on; not a barrier', () => {
        const { table, playerId } = atVessel()
        const { shillings, goods } = table.seat(playerId)

        const [action] = table.send(playerId, {
            type: ActionType.PlaceVessel,
            vesselType: 'ship',
            pawn: 2
        })

        const player = table.seat(playerId)
        expect(player.vessels.ship).toBe(0)
        expect(player.pawns[1].vessel).toBe('ship')
        expect(player.pawns[0].vessel).toBeUndefined()
        expect(player.shillings).toBe(shillings)
        expect(player.goods).toEqual(goods)
        expect(action.revealsInfo).toBeFalsy()
        expect(action).toMatchObject({ metadata: { spaceId: StandingSpace } })
        expect(table.hydrated().machineState).toBe(MachineState.PlayingCards)
        expect(table.asked).toBe(playerId)
        expect(conservationBreaks(canonicalOf(table.hydrated()))).toEqual([])
    })

    it('R-4.2.2 is refused for a pawn off the board, or no vessel held', () => {
        const { table, playerId } = atVessel()
        expect(
            table.refusal(playerId, { type: ActionType.PlaceVessel, vesselType: 'ship', pawn: 3 })
        ).toBe("That pawn isn't on the board.")
        expect(
            table.refusal(playerId, {
                type: ActionType.PlaceVessel,
                vesselType: 'flying-machine',
                pawn: 2
            })
        ).toBe('You have no flying machine in your supply.')
        expect(() =>
            table.send(playerId, { type: ActionType.PlaceVessel, vesselType: 'ship', pawn: 3 })
        ).toThrow("That pawn isn't on the board.")
    })

    it('R-4.2.2, R-4.2-H4 goes under a pawn already on a vessel, which stays on the space, left this turn', () => {
        const { table, playerId } = atVessel()
        table.send(playerId, { type: ActionType.PlaceVessel, vesselType: 'ship', pawn: 1 })
        table.moveTo((state) => {
            giveVessel(state, playerId, 'flying-machine')
            return MachineState.PlayingCards
        })
        const before = table.hydrated().spaces[StandingSpace].vessels

        const [action] = table.send(playerId, {
            type: ActionType.PlaceVessel,
            vesselType: 'flying-machine',
            pawn: 1
        })

        const state = table.hydrated()
        const player = state.getPlayerState(playerId)
        expect(player.pawns[0]).toMatchObject({ spaceId: StandingSpace, vessel: 'flying-machine' })
        expect(player.vessels['flying-machine']).toBe(0)
        expect(state.spaces[StandingSpace].vessels).toEqual({ ...before, ship: before.ship + 1 })
        expect(state.flow.turn?.vesselsLeft).toEqual([{ spaceId: StandingSpace, vessel: 'ship' }])
        expect(boardableVessels(state, StandingSpace, 'ship')).toBe(before.ship)
        expect(action).toMatchObject({ metadata: { spaceId: StandingSpace, left: 'ship' } })
        expect(conservationBreaks(canonicalOf(state))).toEqual([])
    })

    it('R-4.2.2 is refused out of turn', () => {
        const { table, playerId } = atVessel()
        const other = table.order.find((seat) => seat !== playerId)
        assertExists(other, 'The table seats another player')
        expect(
            table.refusal(other, { type: ActionType.PlaceVessel, vesselType: 'ship', pawn: 1 })
        ).toBe(NOT_YOUR_TURN)
    })

    it('R-4.2.2 offers every pawn on the board, per vessel held; none with no vessel', () => {
        const { table, playerId } = atVessel()
        expect(placeVesselOffers(table.hydrated(), playerId)).toEqual([
            { vesselType: 'ship', pawns: [1, 2] }
        ])
        table.send(playerId, { type: ActionType.PlaceVessel, vesselType: 'ship', pawn: 1 })
        expect(placeVesselOffers(table.hydrated(), playerId)).toEqual([])
        expect(table.offered(playerId)).not.toContain(ActionType.PlaceVessel)
        table.moveTo((state) => {
            giveVessel(state, playerId, 'flying-machine')
            return MachineState.PlayingCards
        })
        expect(placeVesselOffers(table.hydrated(), playerId)).toEqual([
            { vesselType: 'flying-machine', pawns: [1, 2] }
        ])
    })
})
