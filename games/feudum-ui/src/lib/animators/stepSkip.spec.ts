import { afterEach, describe, expect, it, vi } from 'vitest'
import { assertExists } from '@tabletop/common'
import {
    ActionType,
    ForfeitCard,
    isBeginDawn,
    isStartRound,
    MachineState,
    Nourish,
    nourishOffer
} from '@tabletop/feudum'
import { holdWrit } from '@tabletop/feudum/testing'
import { AnimationContext } from '@tabletop/frontend-components'
import { fixtureNamed, forfeitRound } from '$lib/testing/fixtures.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { DawnTally } from '$lib/model/dawnTally.svelte.js'
import type { FeudumGameSession } from '$lib/model/session.svelte.js'
import { StepSkip } from './stepSkip.svelte.js'

const Charters = [
    'writ.charter.eastern-kingdom',
    'writ.charter.western-kingdom',
    'writ.charter.northern-kingdom'
] as const

let host: FeudumHost | undefined

afterEach(() => {
    new AnimationContext().actionTimeline.parent?.timeScale(1)
    host?.close()
    host = undefined
})

function step() {
    const context = new AnimationContext()
    const landed = vi.fn()
    context.actionTimeline.to({ t: 0 }, { t: 1, duration: 60, onComplete: landed }, 0)
    return { context, landed }
}

describe('Contract, Animation plan: a press ends the steps of a dawn', () => {
    it('ends what plays at once, with each piece landed', async () => {
        const skip = new StepSkip()
        const { context, landed } = step()
        skip.play(context.actionTimeline)
        const played = context.play()
        expect(skip.playing).toBe(true)
        skip.end()
        await played
        expect(landed).toHaveBeenCalledTimes(1)
        expect(skip.playing).toBe(false)
        expect(skip.ended).toBe(true)
    })

    it('ends every timeline it was given, and the steps still to come, until the state shows', async () => {
        const skip = new StepSkip()
        const [first, second] = [step(), step()]
        skip.play(first.context.actionTimeline)
        skip.play(second.context.actionTimeline)
        const played = Promise.all([first.context.play(), second.context.play()])
        skip.end()
        await played
        expect(first.landed).toHaveBeenCalledTimes(1)
        expect(second.landed).toHaveBeenCalledTimes(1)
        skip.settle()
        expect(skip.ended).toBe(false)
        expect(skip.playing).toBe(false)
    })

    it('a press between two steps ends the next too: it plays nothing', async () => {
        const skip = new StepSkip()
        const [first, next] = [step(), step()]
        skip.play(first.context.actionTimeline)
        const played = first.context.play()
        first.context.actionTimeline.parent?.progress(1)
        await played
        skip.play(next.context.actionTimeline)
        expect(skip.playing).toBe(true)
        skip.end()
        expect(next.context.actionTimeline.duration()).toBe(0)
        await next.context.play()
        expect(next.landed).not.toHaveBeenCalled()
        expect(skip.ended).toBe(true)
    })
})

function pressesAsScoresAreSetOut(session: FeudumGameSession) {
    const pouches = session.pouchAnimator
    const plays = pouches.onGameStateChange.bind(pouches)
    vi.spyOn(pouches, 'onGameStateChange').mockImplementation(async (change) => {
        await plays(change)
        if (isBeginDawn(change.action)) {
            session.endSteps()
        }
    })
}

describe('R-4.12 Contract, Round end: a press as the scores are being set out', () => {
    it('leaves the full table standing, and the session’s end puts it away', async () => {
        const table = await fixtureNamed('dawn-refused').build()
        host = table.host
        const session = await host.openSeat(table.seat)
        const clock = new AnimationContext().actionTimeline.parent
        clock?.timeScale(40)
        await settled(session)
        pressesAsScoresAreSetOut(session)
        const [asked] = host.state.activePlayerIds
        const [kind] = host.state.players.find(({ playerId }) => playerId === asked)?.hand ?? []
        assertExists(kind, 'R-3.2 The seat asked holds its last card')
        await host.send(asked, { type: ActionType.ForfeitCard, kind })
        await vi.waitFor(() => expect(session.updatingVisibleState).toBe(false))
        const dawn = host.actions.find((action) => isBeginDawn(action))
        const record = isBeginDawn(dawn) ? dawn.metadata : undefined
        assertExists(record, 'The dawn played')
        expect(session.dawnTable?.rows.map(({ total }) => total)).toEqual(
            record.sheet.map(({ total }) => total)
        )
        session.dispose()
        expect(session.dawnTable).toBeUndefined()
    })
})

describe('R-4.4-H5 Contract, Round end: another seat’s writs on a shared screen', () => {
    async function dawnShared(name: string) {
        const { host: table } = await fixtureNamed(name).build()
        host = table
        table.edit((state) => {
            for (const [index, { playerId }] of state.players.entries()) {
                holdWrit(state, playerId, Charters[index])
            }
        })
        const screen = await table.openHotseat()
        new AnimationContext().actionTimeline.parent?.timeScale(40)
        await settled(screen)
        return { table, screen }
    }

    /** R-3.2, R-4.10 */
    async function endRound(screen: FeudumGameSession) {
        const [last] = screen.gameState.activePlayerIds
        const [kind] = screen.gameState.getPlayerState(last).hand ?? []
        assertExists(kind, 'R-3.2 The seat asked holds its last card')
        await screen.applyAction({
            ...screen.createPlayerAction(ForfeitCard, { kind }),
            playerId: last
        })
        await settled(screen)
        while (screen.gameState.machineState === MachineState.Nourishing) {
            const [playerId] = screen.gameState.activePlayerIds
            const offer = nourishOffer(screen.gameState, playerId)
            assertExists(offer, 'R-4.10-H4 The seat nourishing waits on decides its feeding')
            await screen.applyAction({
                ...screen.createPlayerAction(Nourish, offer.preselected),
                playerId
            })
            await settled(screen)
        }
    }

    const pressesOf = (screen: FeudumGameSession) =>
        screen.gameState.players
            .filter(({ playerId }) => playerId !== screen.myPlayerId)
            .map(({ playerId }) => screen.writsPressOf(playerId)?.open)

    it(
        'have no press while the dawn’s table stands in their place, and one once it goes',
        { timeout: 15_000 },
        async () => {
            const { screen } = await dawnShared('dawn-refused')
            expect(pressesOf(screen)).toEqual([false, false])
            pressesAsScoresAreSetOut(screen)
            await endRound(screen)
            expect(screen.dawnTable).toBeDefined()
            expect(pressesOf(screen)).toEqual([undefined, undefined])
            await vi.waitFor(() => expect(screen.dawnTable).toBeUndefined(), { timeout: 4000 })
            expect(pressesOf(screen)).toEqual([false, false])
        }
    )

    it(
        'have it while a seat is still to collect, and on a page loaded then',
        { timeout: 15_000 },
        async () => {
            const { table, screen } = await dawnShared('dawn-roll')
            await endRound(screen)
            expect(screen.gameState.machineState).toBe(MachineState.CollectingLandscapes)
            expect(screen.dawnTable).toBeUndefined()
            expect(pressesOf(screen)).toEqual([false, false])
            await forfeitRound(table)
            expect(table.state.machineState).toBe(MachineState.CollectingLandscapes)
            const loaded = await table.openHotseat()
            await settled(loaded)
            expect(loaded.dawnTable).toBeUndefined()
            expect(pressesOf(loaded)).toEqual([false, false])
        }
    )
})

describe('Contract, The board’s view: a press on what follows a dawn', () => {
    it('R-1.2 shows the state at once and sends nothing', async () => {
        const table = await fixtureNamed('dawn-refused').build()
        host = table.host
        const session = await host.openSeat(table.seat)
        const clock = new AnimationContext().actionTimeline.parent
        clock?.timeScale(40)
        await settled(session)
        const follows = new Promise<void>((starts) => {
            session.addGameStateChangeListener(async ({ action, animationContext }) => {
                if (isStartRound(action)) {
                    animationContext.actionTimeline.to(
                        { t: 0 },
                        {
                            t: 1,
                            duration: 60,
                            onStart: () => {
                                clock?.timeScale(1)
                                starts()
                            }
                        }
                    )
                }
            })
        })
        const [asked] = host.state.activePlayerIds
        const [kind] = host.state.players.find(({ playerId }) => playerId === asked)?.hand ?? []
        assertExists(kind, 'R-3.2 The seat asked holds its last card')
        const played = host.send(asked, { type: ActionType.ForfeitCard, kind })
        await follows
        const sent = host.actions.length
        expect(session.updatingVisibleState).toBe(true)
        session.endSteps()
        await vi.waitFor(() => expect(session.updatingVisibleState).toBe(false))
        await played
        expect(host.actions).toHaveLength(sent)
        expect(session.stepSkip.playing).toBe(false)
    })
})

describe('Contract, Round end: a press as what a dawn left to answer comes up', () => {
    it('R-4.12 of a dawn nobody ended puts its table away, and answers nothing', async () => {
        const table = await fixtureNamed('dawn-roll').build()
        host = table.host
        const session = await host.openSeat(table.seat)
        const clock = new AnimationContext().actionTimeline.parent
        clock?.timeScale(40)
        await settled(session)
        const [asked] = host.state.activePlayerIds
        const [kind] = host.state.players.find(({ playerId }) => playerId === asked)?.hand ?? []
        assertExists(kind, 'R-3.2 The seat asked holds its last card')
        await host.send(asked, { type: ActionType.ForfeitCard, kind })
        await settled(session)
        expect(session.isPressLate).toBe(true)
        const puts = vi.spyOn(DawnTally.prototype, 'close')
        const sent = host.actions.length
        session.endSteps()
        expect(puts).toHaveBeenCalledTimes(1)
        puts.mockRestore()
        expect(session.isPressLate, 'the press after it is late too').toBe(true)
        expect(host.actions).toHaveLength(sent)
    })
})
