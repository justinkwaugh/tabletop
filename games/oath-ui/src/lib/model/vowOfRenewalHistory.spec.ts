import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType, OathRuntime, Region } from '@tabletop/oath'
import { describeAction, recordedBurnedFavorTaken } from './actionDescription.js'
import { slotLabel } from './names.js'

// "Whenever any player burns [favor], you take the [favor] instead." The row that burned it says so.
const nameOf = {
    player: (playerId: string) => ({ p1: 'Dana', p2: 'Rhys', p3: 'Ann' })[playerId] ?? playerId,
    site: slotLabel,
    seats: ['p1', 'p2', 'p3']
}
const DOWSING_STICKS = 'relic.dowsing-sticks'
const TOLL_ROADS = 'denizen.order.toll-roads'

function action(
    fields: { type: ActionType; playerId?: string } & Record<string, unknown>
): GameAction {
    return { id: 'a1', gameId: 'g1', source: ActionSource.User, ...fields }
}

function dowsed(metadata: Record<string, unknown> = {}): GameAction {
    return action({
        type: ActionType.UseActionPower,
        playerId: 'p1',
        cardId: DOWSING_STICKS,
        powerIndex: 0,
        metadata: { summary: 'drew a relic', ...metadata }
    })
}

function travelled(metadata: Record<string, unknown> = {}): GameAction {
    return action({
        type: ActionType.Travel,
        playerId: 'p1',
        siteId: 'c2',
        tolls: [TOLL_ROADS],
        metadata: {
            supplySpent: 1,
            tollsPaid: [`${TOLL_ROADS}: burned a favor for the bandits`],
            ...metadata
        }
    })
}

const DOWSED = 'used Dowsing Sticks, placing a secret on it and burning 2 favor: drew a relic'

describe('Vow of Renewal — History says who took the burned favor', () => {
    it('an action recorded without the field reads exactly as before', () => {
        expect(describeAction(dowsed(), nameOf, 'p1')).toBe(DOWSED)
        expect(describeAction(dowsed({ burnedFavorTaken: undefined }), nameOf, 'p2')).toBe(DOWSED)
    })

    it('the row’s own player holds the Vow: they took the burned favor back', () => {
        const row = dowsed({ burnedFavorTaken: [{ playerId: 'p1', count: 2, own: true }] })
        const words = `${DOWSED}; took the 2 burned favor back (Vow of Renewal)`
        expect(describeAction(row, nameOf, 'p1')).toBe(words)
        expect(describeAction(row, nameOf, 'p3')).toBe(words)
    })

    it('another seat holds the Vow: they are named, and read "you" by themselves', () => {
        const row = dowsed({ burnedFavorTaken: [{ playerId: 'p2', count: 2, own: false }] })
        expect(describeAction(row, nameOf, 'p2')).toBe(
            `${DOWSED}; you took the 2 burned favor (Vow of Renewal)`
        )
        expect(describeAction(row, nameOf, 'p3')).toBe(
            `${DOWSED}; Rhys took the 2 burned favor (Vow of Renewal)`
        )
    })

    it('one favor is "the burned favor", after the toll the row already names', () => {
        const before = describeAction(travelled(), nameOf, 'p3')
        expect(before).toBe('traveled to c2, spending 1 Supply; burned 1 favor (Toll Roads)')
        expect(
            describeAction(
                travelled({ burnedFavorTaken: [{ playerId: 'p2', count: 1, own: false }] }),
                nameOf,
                'p3'
            )
        ).toBe(`${before}; Rhys took the burned favor (Vow of Renewal)`)
        expect(
            describeAction(
                travelled({ burnedFavorTaken: [{ playerId: 'p1', count: 1, own: true }] }),
                nameOf,
                'p1'
            )
        ).toBe(`${before}; took the burned favor back (Vow of Renewal)`)
    })

    it('the row’s own player took favor another seat burned: no "back"', () => {
        const won = (metadata: Record<string, unknown> = {}) =>
            action({
                type: ActionType.CampaignResolveVictory,
                playerId: 'p1',
                placements: [],
                burnFavor: true,
                metadata: {
                    warbandsPlaced: 0,
                    relicsTaken: [],
                    bannersSeized: [],
                    seizeBurned: 0,
                    favorBurned: 2,
                    defenderPlayerId: 'p2',
                    ...metadata
                }
            })
        const before = describeAction(won(), nameOf, 'p3')
        expect(before).toBe('took the spoils: burned 2 favor from Rhys')
        const taken = (count: number) => ({
            burnedFavorTaken: [{ playerId: 'p1', count, own: false }]
        })
        for (const viewer of ['p1', 'p3']) {
            expect(describeAction(won(taken(2)), nameOf, viewer)).toBe(
                `${before}; took the 2 burned favor (Vow of Renewal)`
            )
            expect(describeAction(won({ favorBurned: 1, ...taken(1) }), nameOf, viewer)).toBe(
                'took the spoils: burned 1 favor from Rhys; took the burned favor (Vow of Renewal)'
            )
        }
        // The defender holding the Vow took their own favor back: another seat's words, unchanged.
        expect(
            describeAction(
                won({ burnedFavorTaken: [{ playerId: 'p2', count: 2, own: true }] }),
                nameOf,
                'p3'
            )
        ).toBe(`${before}; Rhys took the 2 burned favor (Vow of Renewal)`)
    })

    it('one clause per taker, before the outcome clauses', () => {
        const merged = { mergePiles: { from: Region.Cradle, to: Region.Provinces } }
        const before = describeAction(dowsed(merged), nameOf, 'p3')
        const tail = '; the Cradle discard pile went onto the Provinces pile'
        expect(before.endsWith(tail)).toBe(true)
        expect(
            describeAction(
                dowsed({
                    ...merged,
                    burnedFavorTaken: [
                        { playerId: 'p2', count: 2, own: false },
                        { playerId: 'p3', count: 1, own: false }
                    ]
                }),
                nameOf,
                'p3'
            )
        ).toBe(
            `${before.slice(0, -tail.length)}; Rhys took the 2 burned favor (Vow of Renewal)` +
                `; you took the burned favor (Vow of Renewal)${tail}`
        )
    })

    it('reads the field on exactly the action types whose record declares it', () => {
        const taken = [{ playerId: 'p2', count: 1, own: false }]
        const declaring = Object.values(ActionType).filter((type) =>
            JSON.stringify(OathRuntime.apiActions[type]).includes('"burnedFavorTaken"')
        )
        expect(declaring).toHaveLength(17)
        for (const type of Object.values(ActionType)) {
            const read = recordedBurnedFavorTaken(
                action({ type, playerId: 'p1', metadata: { burnedFavorTaken: taken } })
            )
            expect(read, type).toEqual(declaring.includes(type) ? taken : [])
        }
    })
})
