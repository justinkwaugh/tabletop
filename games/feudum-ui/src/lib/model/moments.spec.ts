import { afterEach, describe, expect, it, vi } from 'vitest'
import { assertExists } from '@tabletop/common'
import {
    ActionType,
    DiscardAnyTime,
    MachineState,
    type HydratedFeudumGameState
} from '@tabletop/feudum'
import { holdWrit, writsNamedIn } from '@tabletop/feudum/testing'
import { askedToDefend, type AskTable } from '$lib/testing/askTable.js'
import { recordedTable } from '$lib/testing/recordedGame.js'
import { seatedAtCards } from '$lib/testing/followUpTable.js'
import { playOutRound } from '$lib/testing/roundEndTable.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { answerOnBoard, stepTo } from '$lib/testing/sessionSteps.js'
import { playWritTurn } from '$lib/testing/writTurn.js'
import {
    isHistoryGroup,
    type HistoryEntry,
    type HistoryGroup,
    type RoundDivider
} from '$lib/utils/actionAggregator.js'
import type { Moment } from './moments.svelte.js'
import type { FeudumGameSession } from './session.svelte.js'

const hosts: FeudumHost[] = []

afterEach(() => {
    for (const host of hosts.splice(0)) {
        host.close()
    }
    vi.restoreAllMocks()
})

function hosted<T extends { readonly host: FeudumHost }>(table: T): T {
    hosts.push(table.host)
    return table
}

const ignored = () => {}

const groupsOf = ({ historyLog }: FeudumGameSession) => historyLog.entries.filter(isHistoryGroup)

const pressable = ({ historyLog }: FeudumGameSession) =>
    historyLog.entries.filter((entry) => entry.kind !== 'epoch')

function groupAt(session: FeudumGameSession, firstIndex: number): HistoryGroup {
    const group = groupsOf(session).find((entry) => entry.firstIndex === firstIndex)
    assertExists(group, `An entry starts at ${firstIndex}`)
    return group
}

function ringOf(session: FeudumGameSession, round: number): RoundDivider {
    const ring = session.historyLog.entries.find(
        (entry): entry is RoundDivider => entry.kind === 'round' && entry.round === round
    )
    assertExists(ring, `Round ${round} has its ring`)
    return ring
}

function opened(session: FeudumGameSession, entry: HistoryEntry): Moment {
    session.moments.open(entry, ignored)
    const { shown } = session.moments
    assertExists(shown, `${entry.id} opens`)
    return shown
}

/** R-3.13, R-3.14.1 */
async function conquered(): Promise<AskTable> {
    const table = hosted(await askedToDefend(['defend', 'tax']))
    const everyone = [table.asked, table.session, table.third]
    await answerOnBoard(table.asked, 'cross')
    await Promise.all(everyone.map(settled))
    await table.session.sendFight()
    await Promise.all(everyone.map(settled))
    return table
}

/** Round 2 starts at 20. */
const roundOver = async () => hosted(await playOutRound(undefined))

const seatAfter = ({ host, seat }: AskTable) =>
    host.order[(host.order.indexOf(seat) + 1) % host.order.length]

describe('Contract, The moment: an entry opened over the table', () => {
    it('is the table as the entry left it, and the table on screen goes nowhere', async () => {
        const { seat, session } = await conquered()
        const { gameState, actions } = session
        const whole = JSON.stringify(gameState.dehydrate())

        const { state, told } = opened(session, groupAt(session, 11))

        expect(state.actionCount).toBe(14)
        expect(told?.step.playerId).toBe(seat)
        expect(told?.step.told.actions.map(({ index }) => index)).toEqual([11, 12, 13])
        expect(session.gameState).toBe(gameState)
        expect(session.actions).toBe(actions)
        expect(JSON.stringify(gameState.dehydrate())).toBe(whole)
        expect(session.isViewingHistory).toBe(false)
        expect(session.historyLog.markedId).toBeUndefined()
    })

    it("R-2.2 a round's ring opens it as the round began, no hand finalised, and tells no entry", async () => {
        const { session } = await roundOver()
        for (const round of [1, 2]) {
            const { state, told } = opened(session, ringOf(session, round))
            expect(state.machineState).toBe(MachineState.SelectingHands)
            expect(state.flow.selection?.finalised ?? []).toEqual([])
            expect(state.roundManager.series.at(-1)?.number).toBe(round)
            expect(told).toBeUndefined()
        }
    })

    it('R-4.12 a dawn opens it as the dawn ended, not the next round', async () => {
        const { session } = hosted(await playOutRound(2))
        const { state, told } = opened(session, groupAt(session, 19))
        expect(state.epoch).toBe('track.epoch.ii')
        expect(state.actionCount).toBe(22)
        expect(told?.step.told.lastIndex).toBe(21)
    })

    it('every entry of a whole game opens, and every one but a ring has words to tell', async () => {
        const { host, next } = hosted(recordedTable())
        const session = await host.openSeat(next)
        await settled(session)
        const kinds = new Set<string>()
        for (const entry of pressable(session)) {
            const { entry: shown, told } = opened(session, entry)
            expect(shown.id).toBe(entry.id)
            kinds.add(entry.kind)
            if (isHistoryGroup(entry)) {
                assertExists(told, `${entry.id} is told`)
                expect(session.stepWords(told.step), entry.id).toBeTruthy()
            }
        }
        expect(kinds.size).toBeGreaterThan(5)
    }, 60_000)

    it('opened from a table stepped back, it is of the entries listed there', async () => {
        const { session } = await conquered()
        await stepTo(session, groupAt(session, 11))
        await settled(session)
        const { state } = opened(session, groupAt(session, 7))
        expect(state.actionCount).toBeLessThan(session.gameState.actionCount)
        expect(session.currentAction?.index).toBe(13)
        expect(session.isViewingHistory).toBe(true)
    })
})

describe('Contract, The moment: its arrows and its close', () => {
    it('go entry by entry and stop at the first and the last; a ring stands between two', async () => {
        const { session } = await roundOver()
        const { moments } = session
        const groups = groupsOf(session).map(({ id }) => id)
        opened(session, ringOf(session, 2))
        expect(moments.beside.before?.id).toBe(groups.at(-1))
        expect(moments.beside.after).toBeUndefined()

        const walked: (string | undefined)[] = []
        while (moments.beside.before) {
            moments.step('before')
            walked.unshift(moments.shown?.entry.id)
        }
        expect(walked).toEqual(groups)
        moments.step('before')
        expect(moments.shown?.entry.id).toBe(groups[0])
        for (const id of groups.slice(1)) {
            moments.step('after')
            expect(moments.shown?.entry.id).toBe(id)
        }
        moments.step('after')
        expect(moments.shown?.entry.id).toBe(groups.at(-1))
    })

    it('closing tells the list the entry last shown, once', async () => {
        const { session } = await conquered()
        const { moments } = session
        const closed = vi.fn()
        moments.open(groupAt(session, 11), closed)
        moments.step('before')
        const last = moments.shown?.entry.id
        moments.close()
        moments.close()
        expect(moments.shown).toBeUndefined()
        expect(closed.mock.calls).toEqual([[last]])
    })

    const Unheld = { altKey: false, ctrlKey: false, metaKey: false, target: null }
    const Scrolls = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'] as const
    const Holds = [{ altKey: true }, { ctrlKey: true }, { metaKey: true }] as const

    function standing(session: FeudumGameSession, focused: 'button' | 'dialog' | undefined) {
        const page = { holds: () => focused, takeFocus: vi.fn(), scroll: vi.fn() }
        session.moments.stands(page)
        return page
    }

    it('its keys are its own while it is open: Escape and the arrows act, a letter does nothing, and none is taken without it', async () => {
        const { session } = await conquered()
        const { moments } = session
        const pressed = (key: string, held: Partial<typeof Unheld> = {}) =>
            moments.key({ key, ...Unheld, ...held })
        const every = ['Escape', 'ArrowLeft', 'ArrowRight', 'f', 'Enter', ' ', 'Tab', ...Scrolls]
        expect(every.filter((key) => pressed(key))).toEqual([])

        const { entry } = opened(session, groupAt(session, 11))
        const before = moments.beside.before?.id
        expect(pressed('f')).toBe(true)
        expect(pressed('c', { metaKey: true })).toBe(false)
        expect(pressed('F5')).toBe(false)
        expect(moments.shown?.entry.id).toBe(entry.id)
        expect(pressed('ArrowLeft')).toBe(true)
        expect(moments.shown?.entry.id).toBe(before)
        expect(pressed('ArrowRight')).toBe(true)
        expect(moments.shown?.entry.id).toBe(entry.id)
        expect(pressed('Escape')).toBe(true)
        expect(moments.shown).toBeUndefined()
    })

    it('no arrow reaches the History under it, whatever is held with it: held, none does anything', async () => {
        const { session } = await conquered()
        const { entry } = opened(session, groupAt(session, 11))
        for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
            for (const held of Holds) {
                expect(session.moments.key({ key, ...Unheld, ...held }), key).toBe(true)
            }
        }
        expect(session.moments.shown?.entry.id).toBe(entry.id)
        for (const key of Scrolls) {
            expect(session.moments.key({ key, ...Unheld }), key).toBe(true)
        }
    })

    it('up, down, a page and either end scroll what it tells, wherever the focus is', async () => {
        const { session } = await conquered()
        opened(session, groupAt(session, 11))
        for (const focused of ['button', 'dialog', undefined] as const) {
            const page = standing(session, focused)
            for (const key of Scrolls) {
                session.moments.key({ key, ...Unheld })
            }
            expect(page.scroll.mock.calls).toEqual(Scrolls.map((key) => [key]))
        }
    })

    it('Enter and Space press its own buttons alone, and Tab from outside brings the focus in', async () => {
        const { session } = await conquered()
        const { moments } = session
        opened(session, groupAt(session, 11))
        const press = (key: string) => moments.key({ key, ...Unheld })
        expect(['Enter', ' ', 'Tab'].map(press)).toEqual([true, true, true])

        const onButton = standing(session, 'button')
        expect(['Enter', ' ', 'Tab'].map(press)).toEqual([false, false, false])
        expect(onButton.takeFocus).not.toHaveBeenCalled()

        const onSheet = standing(session, 'dialog')
        expect(['Enter', ' ', 'Tab'].map(press)).toEqual([true, true, false])
        expect(onSheet.takeFocus).not.toHaveBeenCalled()

        const outside = standing(session, undefined)
        expect(['Enter', ' '].map(press)).toEqual([true, true])
        expect(outside.takeFocus).not.toHaveBeenCalled()
        expect(press('Tab')).toBe(true)
        expect(outside.takeFocus).toHaveBeenCalledOnce()
        expect(moments.shown).toBeDefined()
    })

    it('none opens while a replay has the list; a table busy with an Action keeps none shut', async () => {
        const { session } = await conquered()
        const { moments } = session
        vi.spyOn(session.history, 'isDisabled').mockReturnValue(true)
        opened(session, groupAt(session, 11))
        moments.close()
        vi.restoreAllMocks()

        const replay = session.historyLog.replay(groupAt(session, 11), { holdMs: 0 })
        expect(moments.available).toBe(false)
        moments.open(groupAt(session, 11), ignored)
        expect(moments.shown).toBeUndefined()
        await replay
        await settled(session)
        expect(moments.available).toBe(true)
    })
})

describe('Contract, The moment: play goes on under it', () => {
    it('an Action that arrives leaves it as it is, with an entry after it', async () => {
        const table = await conquered()
        const { host, session } = table
        const before = opened(session, groupAt(session, 11))
        const was = JSON.stringify(before.state.dehydrate())
        expect(session.moments.beside.after).toBeUndefined()
        await host.send(seatAfter(table), { type: ActionType.ForfeitCard, kind: 'tax' })
        await settled(session)

        const after = session.moments.shown
        expect(after?.entry.id).toBe(before.entry.id)
        expect(JSON.stringify(after?.state.dehydrate())).toBe(was)
        expect(session.moments.beside.after?.firstIndex).toBe(15)
        expect(session.actions).toHaveLength(host.actions.length)
    })

    it('R-X.1 an Undo of its last Action shows it as it now ends, and one that takes it takes the moment', async () => {
        const { host, third } = await conquered()
        const turn = groupAt(third, 11)
        const whole = opened(third, turn)
        await host.takeBackFrom(13)
        await settled(third)
        const left = third.moments.shown
        expect(left?.entry.id).toBe(turn.id)
        expect(left?.state.actionCount).toBeLessThan(whole.state.actionCount)

        await host.takeBackFrom(11)
        await settled(third)
        expect(third.moments.shown).toBeUndefined()
        expect(third.moments.beside).toEqual({})
        third.moments.open(turn, ignored)
        expect(third.moments.shown).toBeUndefined()
    })

    it("R-4.4-H5 another seat's discard, a turn's entry till the round's first card, stays open as its own entry", async () => {
        const table = await seatedAtCards(['tax', 'move'], (state, { other }) => {
            holdWrit(state, other, 'writ.mandate.5')
        })
        const { host, seat, other, session } = hosted(table)
        const at = host.actions.length
        const writId = 'writ.mandate.5'
        await host.send(other, { type: ActionType.DiscardWrit, writId, ...DiscardAnyTime })
        await settled(session)
        const closed = vi.fn()
        session.moments.open(groupAt(session, at), closed)
        expect(session.moments.shown?.entry.id).toBe(`turn-${at}`)

        await host.send(seat, { type: ActionType.ForfeitCard, kind: 'tax' })
        await settled(session)
        expect(groupAt(session, at).id).toBe(`single-${at}`)
        expect(session.moments.shown?.entry.id).toBe(`single-${at}`)
        expect(session.moments.beside.after?.firstIndex).toBe(at + 1)
        session.moments.close()
        expect(closed.mock.calls).toEqual([[`single-${at}`]])
    })

    it('R-X.1 an Undo that takes it tells the list the nearest entry still there, once', async () => {
        const { host, third } = await conquered()
        const closed = vi.fn()
        const left = groupsOf(third).at(-2)?.id
        third.moments.open(groupAt(third, 11), closed)
        await host.takeBackFrom(11)
        await settled(third)
        expect(third.moments.shown).toBeUndefined()
        third.moments.letGo()
        third.moments.letGo()
        third.moments.close()
        expect(closed.mock.calls).toEqual([[left]])
    })

    it("R-X.1 an Undo of a round's start takes its ring, and opens it no more", async () => {
        const { host, session } = await roundOver()
        expect(host.actions[20].type).toBe(ActionType.StartRound)
        const second = ringOf(session, 2)
        opened(session, second)
        await host.takeBackFrom(20)
        await settled(session)
        expect(session.moments.shown).toBeUndefined()
        session.moments.open(second, ignored)
        expect(session.moments.shown).toBeUndefined()
        expect(opened(session, ringOf(session, 1)).entry.id).toBe(ringOf(session, 1).id)
    })

    it('R-X.1 an entry in the place of the one undone is not the one that was open, though the page hears of both at once', async () => {
        const table = await conquered()
        const { host, third } = table
        const next = seatAfter(table)
        await host.send(next, { type: ActionType.ForfeitCard, kind: 'tax' })
        await settled(third)
        const { entry } = opened(third, groupAt(third, 15))
        host.takeBackUnheard(15)
        const hand = host.state.players.find(({ playerId }) => playerId === next)?.hand
        const kind = hand?.find((card) => card !== 'tax')
        assertExists(kind, 'It holds another card')
        host.sendUnheard(next, { type: ActionType.ForfeitCard, kind })
        await host.reconcile(third.myPlayer?.id ?? '')
        expect(groupAt(third, 15).id).toBe(entry.id)
        expect(third.moments.shown).toBeUndefined()
    })
})

describe('Contract, The moment: an entry that left the list and comes back', () => {
    it('does not open again by itself', async () => {
        const { session } = await conquered()
        const { entry } = opened(session, groupAt(session, 11))
        await stepTo(session, groupAt(session, 7))
        await settled(session)
        expect(session.moments.shown).toBeUndefined()
        session.history.goToEnd()
        await settled(session)
        expect(groupAt(session, 11).id).toBe(entry.id)
        expect(session.moments.shown).toBeUndefined()
    })
})

describe('docs/hidden-information.md: a moment holds what its looker saw then', () => {
    it('R-4.4.4, R-5.1 for a seat, another seat and an onlooker each is what their own table steps back to', async () => {
        const { host, next } = hosted(recordedTable())
        const other = host.order.find((id) => id !== next)
        assertExists(other, 'Another seat')
        for (const session of [
            await host.openSeat(next),
            await host.openSeat(other),
            await host.openSpectator()
        ]) {
            await settled(session)
            const entries = pressable(session).slice(-30)
            const states = entries.map((entry) => opened(session, entry).state.dehydrate())
            session.moments.close()
            for (const [at, entry] of [...entries.entries()].toReversed()) {
                await stepTo(session, entry)
                await settled(session)
                expect(states[at], entry.id).toEqual(session.gameState.dehydrate())
            }
        }
    }, 120_000)

    it('R-2.2 as a round ends and the next begins, no other seat’s hand is in it', async () => {
        const { host, session } = await roundOver()
        const onlooker = await host.openSpectator()
        await settled(onlooker)
        const handsIn = (state: HydratedFeudumGameState, but?: string) =>
            state.players.filter(({ playerId, hand }) => playerId !== but && hand !== undefined)
        for (const page of [session, onlooker]) {
            const entries = pressable(page)
            expect(entries.length).toBeGreaterThan(8)
            for (const entry of entries) {
                const { state } = opened(page, entry)
                expect(handsIn(state, page.myPlayerId), entry.id).toEqual([])
            }
        }
    })

    it('R-4.4.4 the writs drawn in a turn are in the drawer’s own moment alone', async () => {
        const { session, other, third, spectator, drawn } = hosted(await playWritTurn())
        const named = (page: FeudumGameSession) => {
            const { state, told } = opened(page, groupAt(page, 11))
            return writsNamedIn([state.dehydrate(), told])
        }
        expect(drawn.some((writId) => named(session).includes(writId))).toBe(true)
        for (const page of [other, third, spectator]) {
            expect(drawn.filter((writId) => named(page).includes(writId))).toEqual([])
        }
    })
})
