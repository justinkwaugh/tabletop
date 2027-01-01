import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { ActionType, Goods, type HydratedFeudumGameState } from '@tabletop/feudum'
import { AnimationContext } from '@tabletop/frontend-components'
import type { SeatSupply } from '$lib/model/seatPanel.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { hydrated } from '$lib/testing/sessionSteps.js'
import { planFlights } from './flightPlan.js'
import { PanelTallyAnimator } from './panelTallyAnimator.svelte.js'

const StartsAt = 0.5

function supplyIn(state: HydratedFeudumGameState, playerId: string): SeatSupply {
    const { goods, shillings } = state.getPlayerState(playerId)
    return {
        goods: [{ good: 'iron', count: goods.iron }],
        shillings,
        markers: 0,
        freeDiscs: 0,
        discsOf: 0,
        vessels: [],
        tiles: [],
        beads: [],
        seals: 0
    }
}

/** R-4.6.3 */
async function watchedTrade(reduced: boolean) {
    const { host } = await fixtureNamed('guild-merchant-trade-watched').build()
    const from = hydrated(host.state)
    const sent = host.actions.length
    await host.send('p1', {
        type: ActionType.GuildAction,
        guildId: 'merchant',
        fn: 'trade',
        params: { goods: ['iron', 'iron'] }
    })
    const action = host.actions.slice(sent).find(({ type }) => type === ActionType.GuildAction)
    assertExists(action, 'The trade is recorded')
    const change = { from, to: hydrated(host.state), action, viewerId: 'p2' }
    host.close()
    const animator = new PanelTallyAnimator(() => reduced)
    const animationContext = new AnimationContext()
    const timeline = animationContext.actionTimeline
    timeline.pause()
    animator.onGameStateChange({
        change,
        plan: planFlights(change),
        animationContext,
        startsAt: StartsAt
    })
    // Read before it plays: a timeline drops its calls once they are made.
    const seconds = timeline.duration()
    const shown = () => {
        const { goods, shillings } = animator.supplyOf('p1', supplyIn(from, 'p1'))
        return { iron: goods[0]?.count, shillings }
    }
    const before = { iron: 1, shillings: 7 }
    expect(shown()).toEqual(before)
    return { animator, timeline, seconds, shown, before, after: { iron: 3, shillings: 6 } }
}

describe("Contract, Watching: another seat's panel counts as its pieces land", () => {
    it('R-4.6.3 nothing counts before the flights start, and all of it once they have landed', async () => {
        const { timeline, seconds, shown, before, after } = await watchedTrade(false)
        expect(seconds).toBeGreaterThan(StartsAt + 0.7)
        timeline.time(StartsAt - 0.01)
        expect(shown()).toEqual(before)
        timeline.time(StartsAt + 0.01)
        expect(shown().iron).toBe(before.iron)
        timeline.time(seconds)
        expect(shown()).toEqual(after)
    })

    it('with reduced motion the counts change at once and the change takes no longer', async () => {
        const { timeline, seconds, shown, after } = await watchedTrade(true)
        expect(seconds).toBe(0)
        timeline.time(0.001)
        expect(shown()).toEqual(after)
    })

    it('the State shown, the panel reads it again, and a late landing changes nothing', async () => {
        const { animator, timeline, seconds, shown, before } = await watchedTrade(false)
        animator.settle()
        timeline.time(seconds)
        expect(shown()).toEqual(before)
    })
})

describe('R-4.4-H1 a cost another seat’s tile pays, watched', () => {
    async function watchedMandate() {
        const { host, seat } = await fixtureNamed('writs-mat').build()
        const from = hydrated(host.state)
        const [tileId] = from.getPlayerState(seat).regionTiles
        const watcher = from.players.find(({ playerId }) => playerId !== seat)
        assertExists(watcher, 'Another seat watches')
        const sent = host.actions.length
        await host.send(seat, {
            type: ActionType.PlayMandate,
            writId: 'writ.mandate.5',
            alternative: 'writ.mandate.5.alt.2',
            wildTiles: [{ tileId, good: 'wood' }]
        })
        const action = host.actions.slice(sent).find(({ type }) => type === ActionType.PlayMandate)
        assertExists(action, 'The mandate is recorded')
        const change = { from, to: hydrated(host.state), action, viewerId: watcher.playerId }
        host.close()
        const animator = new PanelTallyAnimator(() => false)
        const animationContext = new AnimationContext()
        const timeline = animationContext.actionTimeline
        timeline.pause()
        const plan = planFlights(change)
        animator.onGameStateChange({ change, plan, animationContext, startsAt: StartsAt })
        const seconds = timeline.duration()
        const supply = (state: HydratedFeudumGameState): SeatSupply => {
            const { goods, shillings } = state.getPlayerState(seat)
            return {
                ...supplyIn(state, seat),
                goods: Goods.map((good) => ({ good, count: goods[good] })),
                shillings
            }
        }
        const counts = ({ goods, shillings }: SeatSupply) => {
            const held = (good: string) => goods.find((one) => one.good === good)?.count
            return { wood: held('wood'), food: held('food'), shillings }
        }
        const seen = [counts(supply(from))]
        for (let at = 0; at <= seconds + 0.05; at += 0.05) {
            timeline.time(Math.min(at, seconds))
            const now = counts(animator.supplyOf(seat, supply(from)))
            if (JSON.stringify(now) !== JSON.stringify(seen.at(-1))) {
                seen.push(now)
            }
        }
        return { seat, tileId, plan, seen, last: counts(supply(change.to)) }
    }

    it('the wood leaves from the tile once, and the panel counts the food and the shillings once each', async () => {
        const { seat, tileId, plan, seen, last } = await watchedMandate()
        const offTheTile = plan.flights.filter(
            ({ from }) =>
                from.kind === 'seat' &&
                from.playerId === seat &&
                from.part.part === 'tile' &&
                from.part.tileId === tileId
        )
        expect(offTheTile).toHaveLength(2)
        expect(seen).toEqual([
            { wood: 0, food: 1, shillings: 7 },
            { wood: 0, food: 0, shillings: 7 },
            { wood: 0, food: 0, shillings: 14 }
        ])
        expect(last).toEqual(seen.at(-1))
    })
})
