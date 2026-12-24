import { describe, expect, it } from 'vitest'
import { GameResult } from '@tabletop/common'
import { TOPPLES } from '../components/cards.js'
import { Empire } from '../components/empires.js'
import { Connection, Region } from '../components/regions.js'
import { FinaleReason } from '../model/gameState.js'
import { supremeEmpire } from '../model/influence.js'
import { PieceKind, SpyPost } from '../model/pieces.js'
import { endTurnEndsGame, lapseTopple } from '../model/topple.js'
import { lay, openTable, presence, spy } from '../testing/position.js'
import type { Table } from '../testing/table.js'
import { ActionType } from './actions.js'
import { NATION_BUILDING, rulesOf } from './gameConfig.js'
import { PaxRuntime } from './runtime.js'
import { MachineState } from './states.js'

const { British, Russian, Afghan } = Empire
const [FIRST_TOPPLE] = TOPPLES
const MARKET = [
    [FIRST_TOPPLE, 4, 5, 11, 13, 14],
    [16, 22, 23, 24, 25, 26]
]

const THE_OTHERS = TOPPLES.slice(1)

function buyTopple(table: Table) {
    return table.act(table.active, { type: ActionType.BuyCard, cardId: FIRST_TOPPLE })
}

// The first player's Britain is supreme: two tribes against one, and a unit of every mode.
function supreme(config = {}) {
    const table = openTable([British, Russian, Afghan], { market: MARKET, config })
    const [me, second, third] = table.state.turnManager.turnOrder
    table.edit((state) => {
        lay(state, me, 3)
        lay(state, second, 45)
        const place = { army: Region.Punjab, road: Connection.KabulPunjab, spyOn: 3 }
        presence(state, me, place)
        state.addTribes(Region.Kabul, me, 1)
        state.addTribes(Region.Kabul, second, 1)
    })
    return { table, me, second, third }
}

describe('a Topple', () => {
    it('needs more units than the other empires together and one of each mode', () => {
        const { table, me, third } = supreme()
        const state = table.hydrated
        expect(supremeEmpire(state)).toBe(British)
        state.addTribes(Region.Kabul, third, 1)
        expect(supremeEmpire(state)).toBeUndefined()
        state.addTribes(Region.Kabul, me, 1)
        expect(supremeEmpire(state)).toBe(British)
        state.removeSpy(3, me, SpyPost.Card)
        expect(supremeEmpire(state)).toBeUndefined()
    })

    it('ends the game for the greatest influence in the supreme empire, loyal or not', () => {
        const { table, me, third } = supreme()
        table.edit((state) => {
            lay(state, me, 32, 39)
            // Britain counts one for the first player's loyalty and one for the Patriot; the
            // third player has spies on three British bands.
            lay(state, me, 21)
            lay(state, me, 86)
            for (const cardId of [32, 21, 86]) spy(state, third, cardId, SpyPost.Patriot)
            state.getPlayerState(third).rupees = 9
            state.getPlayerState(me).tableau = state
                .getPlayerState(me)
                .tableau.filter((card) => card.cardId !== 39)
        })
        buyTopple(table)
        expect(table.state.result).toBe(GameResult.Win)
        expect(table.state.finale).toMatchObject({
            reason: FinaleReason.Supremacy,
            empire: British,
            standings: [{ playerId: me, score: 4 }, { playerId: third, score: 3 }, { score: 0 }]
        })
        expect(table.state.winningPlayerIds).toEqual([me])
    })

    it('that fails thins out the board and culls the tableaus clockwise', () => {
        const table = openTable([British, Russian], { market: MARKET })
        const [me, other] = table.state.turnManager.turnOrder
        table.edit((state) => {
            state.addTribes(Region.Kabul, me, 3)
            state.addArmies(Region.Kabul, British, 2)
            state.addArmies(Region.Kabul, Afghan, 2)
            state.addRoads(Connection.KabulPunjab, Russian, 3)
            lay(state, me, 25)
            lay(state, other, 26, 27, 84)
            state.getPlayerState(other).rupees = 5
        })
        buyTopple(table)
        const state = table.hydrated
        expect(state.tribes(Region.Kabul, me)).toBe(1)
        expect(state.armies(Region.Kabul, British)).toBe(1)
        expect(state.armies(Region.Kabul, Afghan)).toBe(2)
        expect(state.roads(Connection.KabulPunjab, Russian)).toBe(1)
        expect(state.machineState).toBe(MachineState.KeepingCards)
        expect(state.activePlayerIds).toEqual([other])
        expect(() => table.act(other, { type: ActionType.KeepCards, cardIds: [26] })).toThrow(
            /each mode/
        )
        table.act(other, { type: ActionType.KeepCards, cardIds: [27, 84] })
        expect(table.state.machineState).toBe(MachineState.SheddingHand)
        table.act(other, { type: ActionType.ShedHand, cardIds: [26] })
        // The buyer still has an action.
        expect(table.state.machineState).toBe(MachineState.Acting)
        expect(table.state.activePlayerIds).toEqual([me])
        expect(table.state.turn.actionsLeft).toBe(1)
    })

    it('that is the last to fail is decided by military stars and then rupees', () => {
        const table = openTable([British, Russian], { market: MARKET })
        const [, other] = table.state.turnManager.turnOrder
        table.edit((state) => {
            state.discards = [...THE_OTHERS]
            lay(state, other, 26)
        })
        buyTopple(table)
        expect(table.state.finale?.reason).toBe(FinaleReason.LastToppleFailed)
        expect(table.state.winningPlayerIds).toEqual([other])
    })

    it('that is the last to fail scores the military stars, so the other places are ranked too', () => {
        const table = openTable([British, Russian, Afghan], { market: MARKET })
        const [me, second, third] = table.state.turnManager.turnOrder
        table.edit((state) => {
            state.discards = [...THE_OTHERS]
            lay(state, second, 27)
            lay(state, third, 26)
        })
        buyTopple(table)
        expect(table.state.winningPlayerIds).toEqual([second])
        expect(PaxRuntime.scoring.finalScores(table.state)).toEqual({
            [me]: 0,
            [second]: 2,
            [third]: 1
        })
    })

    it('that slips off the market ends the game when it is the last', () => {
        const table = openTable([British, Russian], { market: MARKET })
        const [me, other] = table.state.turnManager.turnOrder
        table.edit((state) => {
            state.discards = [...THE_OTHERS]
            state.turn.actionsLeft = 0
            state.turn.taken = 2
        })
        expect(endTurnEndsGame(table.hydrated)).toBe(true)
        table.act(me, { type: ActionType.EndTurn })
        expect(table.state.result).toBe(GameResult.Draw)
        expect(table.state.winningPlayerIds.toSorted()).toEqual([me, other].toSorted())
    })
})

describe('Nation Building', () => {
    it('scores a success, clears the units but not the gifts, and takes every card back', () => {
        const { table, me, second, third } = supreme({ [NATION_BUILDING]: true })
        table.edit((state) => {
            state.getPlayerState(me).gifts = [2]
            lay(state, second, 93)
            state.getPlayerState(second).rupees = 1
        })
        buyTopple(table)
        // British–Persian Trade is leveraged for two rupees, and the second player has one. With
        // every unit gone, the only thing left to give up is the other card.
        const state = table.hydrated
        expect(state.players.find((player) => player.playerId === me)?.points).toBe(2 + 2)
        expect(state.getPlayerState(third).points).toBe(0)
        expect(state.armyTotal(British) + state.roadTotal(British) + state.tribeTotal(me)).toBe(0)
        expect(state.getPlayerState(me).gifts).toEqual([2])
        expect(state.getPlayerState(second).tableau).toEqual([])
        expect(state.getPlayerState(second).rupees).toBe(0)
        expect(state.machineState).toBe(MachineState.SheddingHand)
        expect(state.activePlayerIds).toEqual([second])
    })

    it('ends when the same empire is supreme twice running, a lapse aside', () => {
        const { table, me } = supreme({ [NATION_BUILDING]: true })
        table.edit((state) => {
            state.lastSupreme = British
            lapseTopple(state, rulesOf(table.game.config), THE_OTHERS[0])
        })
        buyTopple(table)
        expect(table.state.finale?.reason).toBe(FinaleReason.Points)
        expect(table.state.winningPlayerIds).toEqual([me])
    })

    it('starts the run of successes again after a failure', () => {
        const { table, me } = supreme({ [NATION_BUILDING]: true })
        table.edit((state) => {
            state.lastSupreme = British
            state.removeSpy(3, me, SpyPost.Card)
        })
        buyTopple(table)
        expect(table.state.finale).toBeUndefined()
        expect(table.state.lastSupreme).toBeUndefined()
    })
})

describe('a debt', () => {
    it('is forgiven once nothing is left to give', () => {
        const table = openTable([British, Russian])
        const [me] = table.state.turnManager.turnOrder
        table.edit((state) => {
            lay(state, me, 25, 26, 27, 84)
            state.getPlayerState(me).rupees = 0
            state.addTribes(Region.Herat, me, 1)
            state.turn.actionsLeft = 0
            state.turn.taken = 2
        })
        table.act(me, { type: ActionType.EndTurn })
        table.act(me, { type: ActionType.TrimTableau, cardId: 84 })
        expect(table.state.machineState).toBe(MachineState.PayingDebt)
        const piece = { kind: PieceKind.Tribe, region: Region.Herat }
        table.act(me, { type: ActionType.PayDebt, piece })
        expect(table.hydrated.tribeTotal(me)).toBe(0)
        expect(table.state.machineState).toBe(MachineState.PayingDebt)
    })
})
