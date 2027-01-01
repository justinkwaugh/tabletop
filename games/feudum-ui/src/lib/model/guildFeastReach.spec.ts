import { assertExists } from '@tabletop/common'
import { ActionType, feastOffers } from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fixtureNamed, type FixtureName } from '$lib/testing/fixtures.js'
import type { FeudumHost } from '$lib/testing/sessionHarness.js'
import { allSentBy, grownOf, pickCard, pressGrown, pressTarget } from '$lib/testing/sessionSteps.js'
import { settled } from '$lib/testing/sessionHarness.js'
import { guildTarget } from './boardOffer.js'

let hosts: FeudumHost[] = []

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    for (const host of hosts) {
        host.close()
    }
    hosts = []
    vi.restoreAllMocks()
})

const Feasts = [
    'guild-feast',
    'guild-feast-farmer-push',
    'guild-feast-alchemist-push',
    'guild-feast-knight-push',
    'guild-feast-noble-pull',
    'guild-feast-monk-pull',
    'guild-feast-beside-own'
] as const satisfies readonly FixtureName[]

async function opened(name: FixtureName) {
    const { host, seat } = await fixtureNamed(name).build()
    hosts.push(host)
    const other = host.order.find((playerId) => playerId !== seat)
    assertExists(other, 'Another seat plays')
    return { host, seat, other, session: await host.openSeat(seat) }
}

describe('R-3.16.3 every feast the game allows is sent from its guild’s board', () => {
    it.each(Feasts)('%s: no press on the map', async (name) => {
        const { session: first, seat } = await opened(name)
        const allowed = feastOffers(first.gameState, seat).filter(({ reason }) => !reason)
        expect(allowed.length).toBeGreaterThan(0)
        for (const { guildId, opponentId, fn } of allowed) {
            const table = await opened(name)
            const { session } = table
            pickCard(session, 'guild')
            if (!session.guild.grown) {
                await pressTarget(session, guildTarget(guildId))
            }
            if (!grownOf(session).pair) {
                const strip = grownOf(session).opens.find(
                    ({ feast }) => feast?.opponentId === opponentId
                )
                assertExists(strip, `${guildId} shows its ${fn} as a feast with ${opponentId}`)
                await pressGrown(session, strip.press)
            }
            for (let press = 0; press < 8; press += 1) {
                const piece = grownOf(session)
                    .pair?.boards.flatMap(({ pieces }) => pieces)
                    .find(({ role }) => role === 'lit')
                if (!piece?.press) {
                    break
                }
                await pressGrown(session, piece.press)
                if (allSentBy(table).length > 0 || !session.guild.grown) {
                    break
                }
            }
            if (allSentBy(table).length === 0) {
                const counts = grownOf(session).pair?.boards.flatMap((board) => board.counts ?? [])
                const count = counts?.[0]?.choices[0]
                if (count) {
                    await pressGrown(session, count.press)
                }
                await settled(session)
            }
            expect(allSentBy(table)).toEqual([
                expect.objectContaining({ type: ActionType.Feast, guildId, opponentId })
            ])
        }
    })
})
