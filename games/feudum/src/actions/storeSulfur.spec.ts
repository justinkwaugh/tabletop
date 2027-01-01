import { describe, expect, it } from 'vitest'
import { Goods, type Good } from '../data/components.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedFeudumGameState } from '../model/gameState.js'
import { placeMarker } from '../model/locationControl.js'
import {
    FarmerMandate,
    tableInWindow,
    tableMidCard,
    WindowStates,
    MidCardStates,
    type MidCardName,
    type WindowName
} from '../testing/atWill.js'
import { setBarrel } from '../testing/charters.js'
import { holdWrit } from '../testing/combat.js'
import { placeLandscape, playToDawn } from '../testing/dawn.js'
import { setMaster } from '../testing/guilds.js'
import { collectTileOf, giveGood, setUp, showLocation, spaceOfKind } from '../testing/improving.js'
import { ReversibleTable } from '../testing/reversal.js'
import { typesOf } from '../testing/roundEnd.js'
import { tableAtPlayingCards, type Table } from '../testing/table.js'
import { storeSulfurOffer } from './storeSulfur.js'

/** The haversack holds this good alone; the rest lie on one location. */
function onlyInHaversack(state: HydratedFeudumGameState, only: Good): void {
    for (const good of Goods.filter((one) => one !== only)) {
        state.spaces['space.desert.2'].goods[good] += state.supply.haversack[good]
        state.supply.haversack[good] = 0
    }
}

function store(table: Table, playerId: string, toBarrel: number) {
    return table.send(playerId, { type: ActionType.StoreSulfur, toBarrel })
}

function harvestFavours(good: Good, barrel = 0) {
    const table = tableAtPlayingCards(() => ({ cards: ['harvest', 'tax', 'guild'] }))
    const playerId = table.asked
    setUp(table, (state) => {
        showLocation(state, 'space.forest.1', 'farm')
        placeMarker(state, playerId, 'space.forest.1')
        setBarrel(state, playerId, barrel)
        onlyInHaversack(state, good)
    })
    const before = table.seat(playerId).goods.sulfur
    const processed = table.send(playerId, {
        type: ActionType.Harvest,
        revealsInfo: true,
        spaceId: 'space.forest.1',
        mode: 'favours'
    })
    const gained = table.seat(playerId).goods.sulfur - before
    return { table, playerId, before, processed, gained }
}

describe('R-4.10.2 sulfur drawn as a harvest’s favours', () => {
    it('the harvester says where it goes before the turn passes', () => {
        const { table, playerId, processed, before, gained } = harvestFavours('sulfur')

        expect(gained).toBeGreaterThan(0)
        expect(typesOf(processed)).toEqual([ActionType.Harvest])
        expect(table.state.machineState).toBe(MachineState.StoringSulfur)
        expect(table.state.activePlayerIds).toEqual([playerId])
        expect(table.offered(playerId)).toEqual([ActionType.StoreSulfur])

        const after = store(table, playerId, 1)

        expect(table.seat(playerId).barrel).toBe(1)
        expect(table.seat(playerId).goods.sulfur).toBe(before + gained - 1)
        expect(typesOf(after)).toEqual([ActionType.StoreSulfur, ActionType.AdvanceTurn])
        expect(table.asked).not.toBe(playerId)
        expect(table.state.flow.sulfurToStore).toBeUndefined()
    })

    it('all of it may stay in the supply', () => {
        const { table, playerId, before, gained } = harvestFavours('sulfur')

        store(table, playerId, 0)

        expect(table.seat(playerId).barrel).toBe(0)
        expect(table.seat(playerId).goods.sulfur).toBe(before + gained)
        expect(table.state.machineState).toBe(MachineState.PlayingCards)
    })

    it('nothing is asked with a full barrel, or with no sulfur among them', () => {
        for (const { processed } of [harvestFavours('sulfur', 3), harvestFavours('iron')]) {
            expect(typesOf(processed)).toEqual([ActionType.Harvest, ActionType.AdvanceTurn])
        }
    })

    it('refuses more than was gained, more than fits, and a seat not asked', () => {
        const { table, playerId } = harvestFavours('sulfur')
        const other = table.order.find((seat) => seat !== playerId) ?? ''
        expect(table.refusal(playerId, { type: ActionType.StoreSulfur, toBarrel: 2 })).toBe(
            'You gain only 1 sulfur.'
        )
        expect(table.refusal(other, { type: ActionType.StoreSulfur, toBarrel: 0 })).toBe(
            'You have no sulfur to store.'
        )
        expect(storeSulfurOffer(table.hydrated(), other)).toBeUndefined()
        expect(storeSulfurOffer(table.hydrated(), playerId)).toEqual({ gained: 1, mostToBarrel: 1 })
    })
})

function readyForMandate(barrel = 0) {
    return (state: HydratedFeudumGameState, playerId: string) => {
        holdWrit(state, playerId, FarmerMandate)
        setMaster(state, playerId, 'farmer')
        setBarrel(state, playerId, barrel)
    }
}

/** R-4.4.2 The Farmer mandate's three goods, all sulfur. */
function sendMandate(table: Table, playerId: string) {
    table.moveTo((state) => {
        onlyInHaversack(state, 'sulfur')
        return state.machineState
    })
    return table.send(playerId, {
        type: ActionType.PlayMandate,
        writId: FarmerMandate,
        rewardGuild: 'farmer'
    })
}

describe('R-4.10.2 sulfur drawn by a mandate', () => {
    const Windows: readonly WindowName[] = ['before a card', 'hand selection', 'nourishing']

    it.each(Windows)('%s: the seat stores it first, then goes on', (name) => {
        const { table, playerId } = tableInWindow(name, readyForMandate())
        const others = table.state.activePlayerIds.filter((seat) => seat !== playerId)

        sendMandate(table, playerId)

        expect(table.state.machineState).toBe(WindowStates[name])
        expect(table.offered(playerId)).toEqual([ActionType.StoreSulfur])
        expect(storeSulfurOffer(table.hydrated(), playerId)).toEqual({
            gained: 3,
            mostToBarrel: 3
        })
        for (const other of others) {
            expect(table.offered(other)).not.toContain(ActionType.StoreSulfur)
            expect(table.offered(other).length).toBeGreaterThan(0)
        }

        store(table, playerId, 2)

        expect(table.seat(playerId).barrel).toBe(2)
        expect(table.state.machineState).toBe(WindowStates[name])
        expect(table.offered(playerId)).not.toContain(ActionType.StoreSulfur)
        expect(table.offered(playerId).length).toBeGreaterThan(0)
    })

    it('before a card: no card is taken until the sulfur is stored', () => {
        const { table, playerId } = tableInWindow('before a card', readyForMandate())
        const forfeit = { type: ActionType.ForfeitCard, kind: 'tax' }
        expect(table.accepts(playerId, forfeit)).toBe(true)
        sendMandate(table, playerId)
        expect(table.accepts(playerId, forfeit)).toBe(false)
        store(table, playerId, 0)
        expect(table.accepts(playerId, forfeit)).toBe(true)
    })

    it.each<MidCardName>([
        'keeping a draw',
        'placing a disc',
        'inspecting a harvest',
        'committing an attack'
    ])('%s: the card goes on once it is stored', (name) => {
        const { table, playerId } = tableMidCard(name, readyForMandate(1))
        const offered = table.offered(playerId).filter((type) => type !== ActionType.PlayMandate)

        sendMandate(table, playerId)

        expect(table.offered(playerId)).toEqual([ActionType.StoreSulfur])
        expect(storeSulfurOffer(table.hydrated(), playerId)).toEqual({
            gained: 3,
            mostToBarrel: 2
        })

        store(table, playerId, 2)

        expect(table.seat(playerId).barrel).toBe(3)
        expect(table.state.machineState).toBe(MidCardStates[name])
        expect(table.offered(playerId)).toEqual(expect.arrayContaining(offered.slice(0, 1)))
    })
})

describe('R-4.10.2 the ruler’s share of a sulfur mine', () => {
    function tended(barrel = 0) {
        const table = tableAtPlayingCards(() => ({ cards: ['improve', 'move', 'tax', 'guild'] }))
        const serfId = table.asked
        const rulerId = table.order[1]
        const spaceId = spaceOfKind(table.hydrated(), 'farm')
        const tile = { tileId: '' }
        setUp(table, (state) => {
            placeMarker(state, rulerId, spaceId)
            placeMarker(state, serfId, spaceId)
            state.recomputeRanks()
            giveGood(state, serfId, 'wood')
            setBarrel(state, rulerId, barrel)
            tile.tileId = collectTileOf(state, serfId, 'sulfur-mine')
        })
        const since = table.processed.length
        table.send(serfId, {
            type: ActionType.TendLandscape,
            tileId: tile.tileId,
            spaceId,
            collect: true,
            sulfurToBarrel: 1
        })
        return { table, serfId, rulerId, since }
    }

    it('the ruler is asked before the serf’s turn passes', () => {
        const { table, serfId, rulerId } = tended()
        expect(table.state.machineState).toBe(MachineState.StoringSulfur)
        expect(table.state.activePlayerIds).toEqual([rulerId])
        expect(table.offered(serfId)).toEqual([])

        store(table, rulerId, 1)

        expect(table.seat(rulerId).barrel).toBe(1)
        expect(table.seat(serfId).barrel).toBe(1)
        expect(table.state.machineState).toBe(MachineState.PlayingCards)
    })

    it('a full barrel asks nobody', () => {
        const { table } = tended(3)
        expect(table.state.machineState).toBe(MachineState.PlayingCards)
        expect(table.state.flow.sulfurToStore).toBeUndefined()
    })

    it('R-X.2 the serf may take the tending back until the ruler answers', () => {
        const asked = tended()
        const before = new ReversibleTable({
            game: asked.table.game,
            state: asked.table.state,
            played: asked.table.processed.slice(asked.since)
        })
        expect(before.undoTarget(asked.serfId)?.type).toBe(ActionType.TendLandscape)

        store(asked.table, asked.rulerId, 0)
        const after = new ReversibleTable({
            game: asked.table.game,
            state: asked.table.state,
            played: asked.table.processed.slice(asked.since)
        })
        expect(after.undoTarget(asked.serfId)).toBeUndefined()
    })

    it('R-4.12.3 at a dawn the ruler is asked beside the serfs, and the dawn waits for both', () => {
        const spaces: ReturnType<typeof placeLandscape>[] = []
        const { table, order } = playToDawn(2, (state, [ruler, first, second]) => {
            for (const serfId of [first, second]) {
                spaces.push(
                    placeLandscape(state, {
                        rulerId: ruler,
                        serfId,
                        kind: 'sulfur-mine',
                        except: spaces
                    })
                )
            }
        })
        const [ruler, first, second] = order
        const collect = (playerId: string, at: number) =>
            table.send(playerId, {
                type: ActionType.CollectLandscapes,
                spaceIds: [spaces[at]]
            })

        collect(first, 0)
        expect(table.state.activePlayerIds).toEqual([ruler, second])
        expect(table.offered(ruler)).toEqual([ActionType.StoreSulfur])
        expect(table.offered(second)).toEqual([ActionType.CollectLandscapes])

        collect(second, 1)
        expect(table.state.machineState).toBe(MachineState.CollectingLandscapes)
        expect(table.state.activePlayerIds).toEqual([ruler])
        expect(storeSulfurOffer(table.hydrated(), ruler)).toEqual({ gained: 2, mostToBarrel: 2 })

        const after = store(table, ruler, 2)
        expect(table.seat(ruler).barrel).toBe(2)
        expect(typesOf(after).slice(0, 2)).toEqual([
            ActionType.StoreSulfur,
            ActionType.ReplenishMap
        ])
    })

    function dawnWithARulingSerf(barrel = 0) {
        const spaces: ReturnType<typeof placeLandscape>[] = []
        const { table, order } = playToDawn(2, (state, [both, other]) => {
            setBarrel(state, both, barrel)
            for (const [rulerId, serfId] of [
                [both, other],
                [other, both]
            ]) {
                spaces.push(
                    placeLandscape(state, { rulerId, serfId, kind: 'sulfur-mine', except: spaces })
                )
            }
        })
        const [both, other] = order
        table.send(other, { type: ActionType.CollectLandscapes, spaceIds: [spaces[0]] })
        return { table, both, other, own: spaces[1] }
    }

    it('R-4.12.3 a ruler who is a serf too answers both, in either order', () => {
        for (const storesFirst of [true, false]) {
            const { table, both, other, own } = dawnWithARulingSerf()
            expect(table.offered(both)).toEqual([
                ActionType.StoreSulfur,
                ActionType.CollectLandscapes
            ])
            const collect = () =>
                table.send(both, { type: ActionType.CollectLandscapes, spaceIds: [own] })
            if (storesFirst) {
                store(table, both, 1)
                collect()
            } else {
                collect()
                expect(table.offered(both)).toEqual([ActionType.StoreSulfur])
                store(table, both, 1)
            }
            expect(table.seat(both).barrel).toBe(1)
            expect(table.state.activePlayerIds).toEqual([other])
            store(table, other, 0)
            expect(table.state.machineState).not.toBe(MachineState.CollectingLandscapes)
        }
    })

    it('a ruler whose own collection fills its barrel is asked no more', () => {
        const { table, both, other, own } = dawnWithARulingSerf(1)
        const { sulfur } = table.seat(both).goods

        table.send(both, {
            type: ActionType.CollectLandscapes,
            spaceIds: [own],
            sulfurToBarrel: 2
        })

        expect(table.seat(both).barrel).toBe(3)
        expect(table.seat(both).goods.sulfur).toBe(sulfur)
        expect(table.state.activePlayerIds).toEqual([other])
        expect(storeSulfurOffer(table.hydrated(), both)).toBeUndefined()
    })
})
