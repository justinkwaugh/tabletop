import { assertExists, type Point } from '@tabletop/common'
import { flushSync, mount, unmount } from 'svelte'
import { dev } from '$app/environment'
import GameTable from '$lib/components/GameTable.svelte'
import { routeWalk } from '$lib/animators/boardPlan.js'
import type { TrailStep } from '$lib/model/boardOffer.js'
import type { FeudumGameSession } from '$lib/model/session.svelte.js'
import { routeOfStep, spaceGeometry } from '$lib/utils/boardGeometry.js'
import { fixtureNamed, forfeitRound } from './fixtures.js'
import { tableMarkupProblems } from './renderedMarkup.js'
import { settled, type FeudumHost } from './sessionHarness.js'
import TableKeys from './TableKeys.svelte'

export interface FixturePage {
    readonly host: FeudumHost
    readonly seat: string
    show(playerId: string): Promise<void>
    /** One screen for all seats: it follows the seat whose turn it is. */
    showAll(): Promise<void>
    showSpectator(): Promise<void>
    reload(): Promise<void>
    settled(): Promise<void>
    hearKeys(): void
    /** R-3.2 By forfeit, and the round ends by the real roll. */
    forfeitRound(): Promise<void>
    markupProblems(): string[]
    /** R-1.2.3 But for the slots it leaves and takes. */
    roads(steps: readonly Pick<TrailStep, 'from' | 'to' | 'medium'>[]): readonly Point[]
}

export async function openFixture(name: string): Promise<void> {
    if (!dev) {
        throw new Error('Fixtures open on the dev server only')
    }
    const { host, seat } = await fixtureNamed(name).build()
    const target = document.createElement('div')
    target.dataset.gameUi = 'feudum'
    target.style.height = '100vh'
    document.body.replaceChildren(target)

    const sessions = new Map<string, FeudumGameSession>()
    let table: ReturnType<typeof mount> | undefined
    let showing: FeudumGameSession | undefined

    async function show(playerId: string) {
        const session = sessions.get(playerId) ?? (await host.openSeat(playerId))
        sessions.set(playerId, session)
        await mounted(session)
    }

    async function mounted(session: FeudumGameSession) {
        if (table) {
            await unmount(table)
        }
        await settled(session)
        showing = session
        Object.assign(window, { feudumSession: session })
        table = mount(GameTable, { target, props: { gameSession: session } })
        flushSync()
    }

    await show(seat)
    const page: FixturePage = {
        host,
        seat,
        show,
        showAll: async () => mounted(await host.openHotseat()),
        showSpectator: async () => mounted(await host.openSpectator()),
        reload: async () => {
            sessions.delete(seat)
            await show(seat)
        },
        settled: async () => {
            if (!showing) {
                return
            }
            await settled(showing)
            while (showing.stepRun.running) {
                await new Promise((resolve) => requestAnimationFrame(resolve))
            }
            flushSync()
        },
        hearKeys: () => {
            assertExists(showing, 'A table is shown')
            mount(TableKeys, { target: document.body, props: { gameSession: showing } })
            flushSync()
        },
        forfeitRound: () => forfeitRound(host),
        markupProblems: () => {
            assertExists(showing, 'A table is shown')
            return tableMarkupProblems(target, showing.colors)
        },
        roads: (steps) =>
            steps.flatMap((step, index) => {
                const route = routeOfStep(step)
                assertExists(route, `A route from ${step.from} to ${step.to}`)
                return [
                    ...(index > 0 ? [spaceGeometry(step.from).centre] : []),
                    ...routeWalk(route, step.from)
                ]
            })
    }
    Object.assign(window, { feudumFixture: page })
}
