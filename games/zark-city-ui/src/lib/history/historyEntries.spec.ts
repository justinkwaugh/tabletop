import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { historyEntries, historySections } from '@tabletop/card-territory-ui'
import { ActionType } from '@tabletop/zark-city'
import { zarkCityHistory } from './historyEntries.js'

let count = 0
const acted = (type: ActionType, factionId: number): GameAction & { factionId: number } => {
    count += 1
    return {
        id: `action-${count}`,
        gameId: 'game',
        type,
        source: ActionSource.User,
        factionId
    }
}

describe("Zark City's history", () => {
    it('counts rounds from the first turn, the starting cards laid before it', () => {
        // The first player's starting card is laid as the bids are shown.
        const actions = [
            acted(ActionType.PlaceStarter, 1),
            ...[0, 1, 0, 1].flatMap((factionId) => [
                acted(ActionType.DrawCard, factionId),
                acted(ActionType.DrawMore, factionId)
            ])
        ]
        const sections = historySections(historyEntries(actions, zarkCityHistory(0)))
        const listed = sections.toReversed().map(({ title, entries }) => ({
            title,
            colours: entries
                .toReversed()
                .map((entry) => (entry.kind === 'turn' ? entry.factionId : entry.action.type))
        }))
        expect(listed).toEqual([
            { title: 'Setting up', colours: [ActionType.PlaceStarter] },
            { title: 'Round 1', colours: [0, 1] },
            { title: 'Round 2', colours: [0, 1] }
        ])
    })
})
