// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ALL_SIDES, neighborAt, tileDefinition, turnSide } from '@tabletop/cannes'
import { scenario } from '../../testing/scenarios.js'
import { bestTurn, turnsToTry } from './partyTurns.js'

const state = scenario('lay-a-party')
const town = state.town()
const hand = state.getPlayerState(state.activePlayerIds[0]).hand ?? []
const party = hand.find((tileId) => (tileDefinition(tileId).invitations?.length ?? 0) > 0)
const other = hand.find((tileId) => tileDefinition(tileId).invitations === undefined)

describe('turning a tile', () => {
    it('offers each arrangement of the invitations once', () => {
        if (!party) throw Error('The scenario needs a party')
        const invitations = tileDefinition(party).invitations ?? []
        for (const hex of town.openHexes()) {
            const doors = turnsToTry(town, party, hex).map((turns) =>
                invitations
                    .map((side) => turnSide(side, turns))
                    .toSorted()
                    .join()
            )
            expect(new Set(doors).size).toBe(doors.length)
        }
    })

    it('begins with an invitation that a rod can reach', () => {
        if (!party) throw Error('The scenario needs a party')
        const invitations = tileDefinition(party).invitations ?? []
        for (const hex of town.openHexes()) {
            const turns = turnsToTry(town, party, hex)
            if (turns.length < ALL_SIDES.length) continue
            const best = bestTurn(town, party, hex, turns)
            const isReached = invitations.some((side) =>
                town.isBuilt(neighborAt(hex, turnSide(side, best)))
            )
            expect(isReached).toBe(true)
        }
    })

    it('leaves the other tiles as they are', () => {
        if (!other) throw Error('The scenario needs a tile that is no party')
        for (const hex of town.openHexes()) {
            expect(turnsToTry(town, other, hex).length).toBeLessThanOrEqual(1)
        }
    })
})
