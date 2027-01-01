import {
    Charters,
    writRegistry,
    type HydratedFeudumGameState,
    type KingdomCharter
} from '@tabletop/feudum'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stateAtCards } from '$lib/testing/sessionSteps.js'
import { charterLadderOf, kingdomCharterOf } from './charterLadder.js'

const Kingdoms = Charters.filter((charter) => charter.kind === 'kingdom')

function ruling(state: HydratedFeudumGameState, { spaces }: KingdomCharter, many: number) {
    const { playerId } = state.players[0]
    for (const space of Object.values(state.spaces)) {
        space.ruler = undefined
    }
    for (const spaceId of spaces.slice(0, many)) {
        state.spaces[spaceId].ruler = { playerId, subject: false }
    }
    return playerId
}

const litOf = (charter: KingdomCharter, state: HydratedFeudumGameState, playerId: string) =>
    charterLadderOf(charter, state, playerId).rungs.filter(({ lit }) => lit)

describe('a kingdom charter’s ladder (contract: Card preview)', () => {
    afterEach(() => {
        vi.restoreAllMocks()
    })

    it('is told of six charters, and of them face up alone', () => {
        expect(Kingdoms).toHaveLength(6)
        for (const { id } of Charters) {
            const kingdom = Kingdoms.find((charter) => charter.id === id)
            expect(kingdomCharterOf({ kind: 'writ', faceShown: true, writId: id })).toBe(kingdom)
            expect(kingdomCharterOf({ kind: 'writ', faceShown: false, writId: id })).toBeUndefined()
        }
        expect(kingdomCharterOf({ kind: 'writ', faceShown: false })).toBeUndefined()
        expect(kingdomCharterOf({ kind: 'bead', faceShown: true })).toBeUndefined()
        expect(kingdomCharterOf(undefined)).toBeUndefined()
    })

    it('R-6.2-H1 has a rung for each number the charter prints', async () => {
        const state = await stateAtCards()
        for (const charter of Kingdoms) {
            const { rungs, ruled } = charterLadderOf(charter, state, undefined)
            expect(rungs.map(({ spaces }) => spaces)).toEqual(
                charter.vpByLocationsRuled.map((_, index) => index + 1)
            )
            expect(rungs.map(({ vp }) => vp)).toEqual(charter.vpByLocationsRuled)
            expect(rungs.some(({ lit }) => lit)).toBe(false)
            expect(ruled).toBe(0)
        }
    })

    it('R-4.4.3 lights what the engine pays, from none of its spaces to all, past the last it prints too', async () => {
        const state = await stateAtCards()
        for (const charter of Kingdoms) {
            const { spaces, vpByLocationsRuled } = charter
            for (let many = 0; many <= spaces.length; many += 1) {
                const playerId = ruling(state, charter, many)
                const paid = writRegistry.charterScore(charter.id, state, playerId)
                const rows = many === 0 ? [] : [Math.min(many, vpByLocationsRuled.length)]
                const lit = litOf(charter, state, playerId)
                expect(lit.map((rung) => rung.spaces)).toEqual(rows)
                expect(lit.map(({ vp }) => vp)).toEqual(many === 0 ? [] : [paid])
                expect(charterLadderOf(charter, state, playerId).ruled).toBe(many)
            }
        }
    })

    it('R-6.2-H1 follows the engine should it pay another row', async () => {
        const [charter] = Kingdoms
        const state = await stateAtCards()
        const playerId = ruling(state, charter, charter.spaces.length)
        const [first] = charter.vpByLocationsRuled
        vi.spyOn(writRegistry, 'charterScore').mockReturnValue(first)
        expect(litOf(charter, state, playerId)).toEqual([{ spaces: 1, vp: first, lit: true }])
    })
})
