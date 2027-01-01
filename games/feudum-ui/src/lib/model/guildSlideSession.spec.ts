import { setCarts, setMarket, setMaster } from '@tabletop/feudum/testing'
import { ActionType, MachineState } from '@tabletop/feudum'
import { flushSync } from 'svelte'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SlideFastSeconds, SlideInSeconds } from '$lib/animators/guildSlider.svelte.js'
import type { FeudumGameSession } from '$lib/model/session.svelte.js'
import { guildTable, type GuildTable } from '$lib/testing/guildTable.js'
import { settled } from '$lib/testing/sessionHarness.js'
import { pickCard, undo } from '$lib/testing/sessionSteps.js'
import { slideForThePick } from '$lib/testing/slidingBoards.svelte.js'

const In = { west: 600, east: 500 }
/** What a frame or two may add or leave out, in seconds. */
const Slack = 0.08

describe('Contract, Guild and Feast: how long the boards slide for what moves them', () => {
    let table: GuildTable | undefined
    let stop: (() => void) | undefined

    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined)
        vi.stubGlobal('requestAnimationFrame', (frame: (at: number) => void) =>
            setTimeout(() => frame(performance.now()), 8)
        )
    })
    afterEach(() => {
        stop?.()
        table?.host.close()
        table = undefined
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
    })

    /** R-4.7 */
    async function opened() {
        table = await guildTable((state, { seat }) => {
            setMaster(state, seat, 'merchant')
            setMarket(state, { wood: 1 })
            setCarts(state, { wood: 2, iron: 3, food: 3, sulfur: 3, saltpeter: 3 })
        })
        stop = slideForThePick(table.session, In)
        flushSync()
        return table
    }

    /** In seconds. */
    async function slideTime({ guildSlider }: FeudumGameSession, move: () => Promise<void> | void) {
        const from = guildSlider.slide.west
        const time = (async () => {
            while (guildSlider.slide.west === from) {
                await new Promise((resolve) => setTimeout(resolve, 1))
            }
            const started = performance.now()
            while (guildSlider.drawn.west !== guildSlider.slide.west) {
                await new Promise((resolve) => setTimeout(resolve, 1))
            }
            return (performance.now() - started) / 1000
        })()
        await move()
        return time
    }

    const pushTheWood = ({ host, seat }: GuildTable) =>
        host.send(seat, {
            type: ActionType.GuildAction,
            guildId: 'merchant',
            fn: 'push',
            params: { goods: ['wood'] }
        })

    it('R-4.7 an Action this screen did not send, which asks for a reeve, slides its side in within 0.2 s', async () => {
        const open = await opened()
        const { session } = open
        const took = await slideTime(session, () => pushTheWood(open))
        expect(session.gameState.machineState).toBe(MachineState.PlacingDisc)
        expect(session.guildSlider.slide).toEqual({ west: In.west, east: 0 })
        expect(took).toBeGreaterThan(Slack)
        expect(took).toBeLessThan(SlideFastSeconds + Slack)
    })

    it('R-3.16 the seat’s own press slides them over 0.4 s, after a step through the history too', async () => {
        const { session } = await opened()
        for (const step of ['none', 'history'] as const) {
            if (step === 'history') {
                await session.history.goToPreviousAction()
                await settled(session)
                await session.history.goToEnd()
                await settled(session)
            }
            const took = await slideTime(session, () => pickCard(session, 'guild'))
            expect(took, step).toBeGreaterThan(SlideInSeconds - Slack)
            await undo(session)
            await new Promise((resolve) => setTimeout(resolve, SlideInSeconds * 1000 + 50))
        }
    })
})
