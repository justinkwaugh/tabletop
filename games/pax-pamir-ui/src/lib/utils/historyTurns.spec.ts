import { describe, expect, it } from 'vitest'
import { Prng } from '@tabletop/common'
import {
    ActionType,
    Connection,
    Empire,
    Region,
    Side,
    isChooseLoyalty,
    isEndTurn,
    isRefreshMarket
} from '@tabletop/pax-pamir'
import { Table, openTable } from '@tabletop/pax-pamir/testing'
import { actionStory } from './describe.js'
import { historyTurns } from './historyTurns.js'

function playedOut(count: number, seed: number) {
    const table = new Table(count)
    const random = new Prng({ seed, invocations: 0 })
    while (table.state.activePlayerIds.length > 0) table.playBot(random)
    return table.processed
}

describe('the history of a whole game', () => {
    const actions = playedOut(4, 2)
    const blocks = historyTurns(actions)

    it('tells every action that shows on the table', () => {
        const silent = actions.filter((action) => actionStory(action) === undefined)
        expect(
            silent.filter(
                (action) =>
                    !isChooseLoyalty(action) && !isEndTurn(action) && !isRefreshMarket(action)
            )
        ).toEqual([])
    })

    it('gives a turn one block, whoever else acts in it', () => {
        const turns = blocks.filter((block) => block.playerId !== undefined)
        const ended = actions.filter(isEndTurn).map((action) => action.playerId)
        expect(turns.length).toBeGreaterThan(20)
        expect(turns.slice(0, ended.length).map((block) => block.playerId)).toEqual(ended)
        for (const { playerId, lines } of turns) {
            expect(lines[0]?.action.playerId).toBe(playerId)
        }
    })

    it('leaves no line without words', () => {
        for (const { lines } of blocks) {
            expect(lines.length).toBeGreaterThan(0)
            for (const { story } of lines) {
                expect(story.main.length).toBeGreaterThan(0)
                expect(story.details.every((row) => row.length > 0)).toBe(true)
            }
        }
    })
})

describe('roads', () => {
    it('are told in one line when built one after another', () => {
        const table = openTable([Empire.Russian, Empire.British])
        const [me = ''] = table.state.turnManager.turnOrder
        // Leveraged, so its details tell of the rupees.
        const trade = 92
        table.edit((state) => {
            state.getPlayerState(me).hand.push(trade)
        })
        table.act(me, { type: ActionType.PlayCard, cardId: trade, side: Side.Left })
        const connections = [Connection.PersiaHerat, Connection.TranscaspianPersia]
        for (const connection of connections)
            table.act(me, { type: ActionType.PlaceUnit, connection })
        const lines = historyTurns(table.processed).at(-1)?.lines ?? []
        expect(lines.map(({ story }) => story.main)).toEqual([
            ['Played ', { card: trade }, ' in ', { region: Region.Persia }],
            ['Built roads, ', { road: connections[0] }, ' and ', { road: connections[1] }]
        ])
    })
})
