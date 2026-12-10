import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType, HOMEWORLD_SYSTEM_IDS, PyramidColor } from '@tabletop/homeworlds'
import { changesBoard, historyEntries, turnEntries } from './historyEntries.js'

let counter = 0
function action(playerId: string, fields: { type: string } & Record<string, unknown>): GameAction {
    counter += 1
    return { id: `a${counter}`, gameId: 'g', source: ActionSource.User, playerId, ...fields }
}

describe('historyEntries', () => {
    it('reads actions from their metadata and groups them by turn', () => {
        const entries = historyEntries([
            action('a', {
                type: ActionType.Sacrifice,
                ship: 20,
                metadata: { systemId: HOMEWORLD_SYSTEM_IDS[0], abandonedStars: [] }
            }),
            action('a', {
                type: ActionType.Build,
                systemId: HOMEWORLD_SYSTEM_IDS[0],
                color: PyramidColor.Green,
                metadata: { piece: 18, homeworldOf: 'a', turnEnded: true }
            }),
            action('b', { type: ActionType.EndTurn, metadata: { passed: true, unused: 0 } })
        ])
        expect(entries).toMatchObject([
            { kind: 'sacrifice', playerId: 'a', ship: 20, turnEnded: false },
            { kind: 'build', playerId: 'a', piece: 18, at: { kind: 'homeworld', playerId: 'a' } },
            { kind: 'endTurn', playerId: 'b', passed: true }
        ])
        const turns = turnEntries(entries)
        expect(turns).toHaveLength(2)
        expect(turns[0]).toMatchObject({ kind: 'turn', playerId: 'a', firstIndex: 0, lastIndex: 1 })
    })

    it('names no homeworld a sacrifice recorded without its owner', () => {
        const [legacy, recorded] = historyEntries([
            action('a', {
                type: ActionType.Sacrifice,
                ship: 20,
                metadata: { systemId: HOMEWORLD_SYSTEM_IDS[0], abandonedStars: [] }
            }),
            action('a', {
                type: ActionType.Sacrifice,
                ship: 21,
                metadata: {
                    systemId: HOMEWORLD_SYSTEM_IDS[0],
                    abandonedStars: [],
                    homeworldOf: 'a'
                }
            })
        ])
        expect(legacy).toMatchObject({ kind: 'sacrifice', at: undefined })
        expect(recorded).toMatchObject({ at: { kind: 'homeworld', playerId: 'a' } })
    })

    it('reads where a trade or capture happened, when the action records it', () => {
        const [legacyTrade, trade, capture] = historyEntries([
            action('a', {
                type: ActionType.Trade,
                ship: 20,
                color: PyramidColor.Blue,
                metadata: { piece: 30 }
            }),
            action('a', {
                type: ActionType.Trade,
                ship: 30,
                color: PyramidColor.Red,
                metadata: { piece: 6, systemId: 12 }
            }),
            action('a', {
                type: ActionType.Capture,
                ship: 9,
                metadata: { fromOwnerId: 'b', systemId: HOMEWORLD_SYSTEM_IDS[1], homeworldOf: 'b' }
            })
        ])
        expect(legacyTrade).toMatchObject({ kind: 'trade', at: undefined })
        expect(trade).toMatchObject({ kind: 'trade', at: { kind: 'star', piece: 12 } })
        expect(capture).toMatchObject({
            kind: 'capture',
            fromOwnerId: 'b',
            at: { kind: 'homeworld', playerId: 'b' }
        })
    })

    it('counts a system a catastrophe emptied, not one it took the star of', () => {
        const destroyed = (stars: number[], systemRemoved: boolean) =>
            action('a', {
                type: ActionType.Catastrophe,
                systemId: 12,
                color: PyramidColor.Red,
                metadata: { destroyed: { stars, ships: [], systemRemoved } }
            })
        const entries = historyEntries([destroyed([], true), destroyed([12], true)])
        expect(entries.map((entry) => entry.kind === 'catastrophe' && entry.emptied)).toEqual([
            true,
            false
        ])
    })

    it('offers no replay of a turn that only passed', () => {
        const turns = turnEntries(
            historyEntries([
                action('a', {
                    type: ActionType.Build,
                    systemId: HOMEWORLD_SYSTEM_IDS[0],
                    color: PyramidColor.Green,
                    metadata: { piece: 18, turnEnded: true }
                }),
                action('b', { type: ActionType.EndTurn, metadata: { passed: true, unused: 0 } })
            ])
        )
        expect(turns.map((turn) => turn.kind === 'turn' && changesBoard(turn))).toEqual([
            true,
            false
        ])
    })
})
