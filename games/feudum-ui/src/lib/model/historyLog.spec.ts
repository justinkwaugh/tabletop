import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { assertExists } from '@tabletop/common'
import {
    ActionType,
    cardTurnSeat,
    DiscardAnyTime,
    isFinaliseHand,
    MachineState
} from '@tabletop/feudum'
import { holdWrit, writsNamedIn } from '@tabletop/feudum/testing'
import {
    isHistoryGroup,
    type HistoryGroup,
    type RoundDivider
} from '$lib/utils/actionAggregator.js'
import { askedToDefend, type AskTable } from '$lib/testing/askTable.js'
import { recordedTable } from '$lib/testing/recordedGame.js'
import { playOutRound, type RoundEndTable } from '$lib/testing/roundEndTable.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import type { BoardAnimator } from '$lib/animators/boardAnimator.svelte.js'
import type { FeudumGameSession } from './session.svelte.js'
import { answerOnBoard, stepTo } from '$lib/testing/sessionSteps.js'
import { playWritTurn } from '$lib/testing/writTurn.js'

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

function groupAt(session: FeudumGameSession, firstIndex: number): HistoryGroup {
    const group = session.historyLog.entries
        .filter(isHistoryGroup)
        .find((entry) => entry.firstIndex === firstIndex)
    assertExists(group, `An entry starts at ${firstIndex}`)
    return group
}

function roundDivider(session: FeudumGameSession, round: number) {
    const divider = session.historyLog.entries.find(
        (entry): entry is RoundDivider => entry.kind === 'round' && entry.round === round
    )
    assertExists(divider, `Round ${round} has its interstitial`)
    return divider
}

/** R-3.13, R-3.14.1 */
async function conquered(): Promise<AskTable> {
    const table = hosted(await askedToDefend(['defend', 'tax']))
    const { asked, session, third } = table
    await answerOnBoard(asked, 'cross')
    for (const seat of [asked, session, third]) {
        await settled(seat)
    }
    flushSync()
    await session.sendFight()
    for (const seat of [asked, session, third]) {
        await settled(seat)
    }
    flushSync()
    return table
}

/** Round 2 starts at 20 on a roll at 18 and its end at 19. */
function roundOver(): Promise<RoundEndTable> {
    return playOutRound(undefined).then(hosted)
}

/** R-4.11.2, R-4.12 */
function dawned(): Promise<RoundEndTable> {
    return playOutRound(2).then(hosted)
}

interface Step {
    readonly index: number | undefined
    readonly fromCount: number | undefined
    readonly toCount: number
    readonly shown: string
}

function watchSteps(
    session: FeudumGameSession,
    during?: (seen: Parameters<BoardAnimator['onGameStateChange']>[0]) => void
) {
    const steps: Step[] = []
    const { boardAnimator, flightAnimator } = session
    const plans = vi.spyOn(flightAnimator, 'plan')
    const change = boardAnimator.onGameStateChange.bind(boardAnimator)
    vi.spyOn(boardAnimator, 'onGameStateChange').mockImplementation(async (seen) => {
        steps.push({
            index: seen.action?.index,
            fromCount: seen.from?.actionCount,
            toCount: seen.to.actionCount,
            shown: JSON.stringify([
                seen.from?.dehydrate(),
                seen.to.dehydrate(),
                seen.action,
                plans.mock.results.at(-1)?.value
            ])
        })
        during?.(seen)
        return change(seen)
    })
    return steps
}

const hold = { holdMs: 0 }

describe('R-4.4-H5 A writ discarded at any time in the log', () => {
    it("R-4.4-H5 a third seat's discard while the defender is asked is its own entry, not the attack's", async () => {
        const table = hosted(
            await askedToDefend(['defend', 'tax'], (state, seat) => {
                state.turnManager.turnOrder
                    .filter((playerId) => playerId !== seat)
                    .forEach((playerId, at) =>
                        holdWrit(
                            state,
                            playerId,
                            (['writ.mandate.5', 'writ.mandate.7'] as const)[at]
                        )
                    )
            })
        )
        const { host, asked, session, seat, third } = table
        const thirdId = third.myPlayerId
        assertExists(thirdId, 'A third seat')
        const writId = third.gameState.getPlayerState(thirdId).writs?.[0]
        assertExists(writId, 'The third seat holds a writ')

        await host.send(thirdId, { type: ActionType.DiscardWrit, writId, ...DiscardAnyTime })
        await settled(asked)
        flushSync()
        expect(asked.gameState.machineState).toBe(MachineState.AwaitingDefence)
        await answerOnBoard(asked, 'cross')
        for (const watcher of [asked, session, third]) {
            await settled(watcher)
        }
        flushSync()

        const groups = session.historyLog.entries.filter(isHistoryGroup)
        const turn = groups.find(({ actions }) =>
            actions.some(({ type }) => type === ActionType.Conquer)
        )
        expect(turn?.kind).toBe('turn')
        expect(turn?.playerId).toBe(seat)
        expect(turn?.actions.filter(({ playerId }) => playerId === thirdId)).toEqual([])
        expect(turn?.actions.map(({ type }) => type)).toContain(ActionType.AnswerAttack)
        const discard = groups.find(({ actions }) =>
            actions.some(({ type }) => type === ActionType.DiscardWrit)
        )
        expect(discard?.kind).toBe('single')
        expect(discard?.actions.map(({ playerId }) => playerId)).toEqual([thirdId])
    })
})

describe('R-2.2 Where an entry leaves the table', () => {
    it('R-2.2 A round shows the table as it began: on StartRound, no hand finalised', async () => {
        const { host, session } = await roundOver()
        expect(host.actions[20].type).toBe(ActionType.StartRound)

        await stepTo(session, roundDivider(session, 2))
        await settled(session)

        expect(session.isViewingHistory).toBe(true)
        expect(session.currentAction?.index).toBe(20)
        expect(session.actions).toHaveLength(21)
        expect(session.gameState.machineState).toBe(MachineState.SelectingHands)
        expect(session.gameState.roundManager.series.at(-1)?.number).toBe(2)
    })

    it('R-2.2 Round 1 likewise, from after it has ended: at 6, before any finaliser', async () => {
        const { host, session } = await roundOver()
        expect(host.actions[6].type).toBe(ActionType.StartRound)

        await stepTo(session, roundDivider(session, 1))
        await settled(session)

        expect(session.currentAction?.index).toBe(6)
        expect(session.gameState.machineState).toBe(MachineState.SelectingHands)
        expect(session.gameState.flow.selection?.finalised).toEqual([])
    })

    it('R-3.2 A turn shows the table as it ended: on its last Action, not the AdvanceTurn after', async () => {
        const { host, seat, session } = await conquered()
        expect(host.actions[13].type).toBe(ActionType.CommitAttack)
        expect(host.actions[14].type).toBe(ActionType.AdvanceTurn)
        const turn = groupAt(session, 11)
        expect(turn.jumpIndex).toBe(13)

        await stepTo(session, turn)
        await settled(session)

        expect(session.currentAction?.index).toBe(13)
        expect(cardTurnSeat(session.gameState)).toBe(seat)
    })

    it('R-4.12 A dawn shows the table as it ended: its round`s end, not the next round', async () => {
        const { host, session } = await dawned()
        expect(host.actions[21].type).toBe(ActionType.EndRound)
        expect(host.actions[22].type).toBe(ActionType.StartRound)
        const dawn = groupAt(session, 19)
        expect(dawn.jumpIndex).toBe(21)

        await stepTo(session, dawn)
        await settled(session)

        expect(session.currentAction?.index).toBe(21)
        expect(session.gameState.epoch).toBe('track.epoch.ii')
    })

    it('The list follows what is shown, and the live table brings it all back', async () => {
        const { session } = await conquered()
        await stepTo(session, roundDivider(session, 1))
        await settled(session)

        expect(session.historyLog.entries.filter(isHistoryGroup).at(-1)?.firstIndex).toBe(5)

        session.history.goToEnd()
        await settled(session)

        expect(groupAt(session, 11).lastIndex).toBe(13)
    })
})

describe('R-X.1 An Undo from another seat between the press and what it does', () => {
    it('takes the entry: its triangle does nothing', async () => {
        const { host, third } = await conquered()
        const turn = groupAt(third, 11)
        expect(turn.replays).toBe(true)
        await host.takeBackFrom(11)
        const steps = watchSteps(third)
        await third.historyLog.replay(turn, hold)
        await settled(third)
        expect(steps).toEqual([])
        expect(third.isViewingHistory).toBe(false)
        expect(third.historyLog.markedId).toBeUndefined()
        expect(third.historyLog.available).toBe(true)
    })
})

describe('Contract, Game log and history: where you are in the list', () => {
    const markOf = (session: FeudumGameSession) => session.historyLog.markedId
    const step = async (
        session: FeudumGameSession,
        to: 'goToPreviousAction' | 'goToNextAction'
    ) => {
        await session.history[to]()
        await settled(session)
    }
    function holding(session: FeudumGameSession): string | undefined {
        const { currentAction, historyLog } = session
        const index = currentAction?.index
        const holder = historyLog.entries.find((entry) =>
            isHistoryGroup(entry)
                ? entry.actions.some((action) => action.index === index)
                : entry.kind === 'round' && entry.jumpIndex === index
        )
        return holder?.id
    }

    it('none on the live table', async () => {
        const { session } = await conquered()
        expect(markOf(session)).toBeUndefined()
        await stepTo(session, groupAt(session, 7))
        await settled(session)
        session.history.goToEnd()
        await settled(session)
        expect(markOf(session)).toBeUndefined()
    })

    it('stepped to any entry’s last Action, that entry has the mark', async () => {
        const { session } = await conquered()
        const groups = session.historyLog.entries.filter(isHistoryGroup)
        expect(groups.length).toBeGreaterThan(3)
        for (const group of groups) {
            session.history.goToEnd()
            await settled(session)
            await stepTo(session, group)
            await settled(session)
            expect(session.currentAction?.index).toBe(group.lastIndex)
            expect(markOf(session)).toBe(group.id)
        }
    })

    it("a round's start has it on its ring, not on the entry before", async () => {
        const { session } = await roundOver()
        const ring = roundDivider(session, 2)
        await stepTo(session, ring)
        await settled(session)
        expect(markOf(session)).toBe(ring.id)
        expect(session.historyLog.entries.at(-1)?.id).toBe(ring.id)
    })

    it("follows the platform's step buttons, back to the first Action and on again", async () => {
        const { session } = await roundOver()
        await stepTo(session, roundDivider(session, 2))
        await settled(session)
        const marked = new Set([String(markOf(session))])
        while (session.history.hasPreviousAction) {
            await step(session, 'goToPreviousAction')
            if (session.currentAction) {
                const id = holding(session)
                expect(markOf(session)).toBe(id ?? session.historyLog.entries.at(-1)?.id)
                marked.add(String(markOf(session)))
            } else {
                expect(markOf(session)).toBeUndefined()
                break
            }
        }
        expect(marked.has('round-2')).toBe(true)
        expect(marked.size).toBeGreaterThan(5)
        await step(session, 'goToNextAction')
        expect(markOf(session)).toBe(holding(session))
    })

    it('while a replay runs its entry alone has it, and then the step shown again', async () => {
        const { session } = await conquered()
        const turn = groupAt(session, 11)
        const hands = groupAt(session, 7)
        const seen: (string | undefined)[] = []
        watchSteps(session, () => seen.push(markOf(session)))

        await stepTo(session, turn)
        await settled(session)
        await step(session, 'goToPreviousAction')
        const before = markOf(session)
        seen.length = 0
        await session.historyLog.replay(turn, hold)
        await settled(session)
        expect(seen).toEqual(seen.map(() => turn.id))
        expect(markOf(session)).toBe(before)

        await stepTo(session, hands)
        await settled(session)
        expect(markOf(session)).toBe(hands.id)
    })
})

describe('R-2.2 Replay', () => {
    it('R-3.13, R-3.14 A turn replays from before its first Action through its last, on the animators', async () => {
        const { session } = await conquered()
        const steps = watchSteps(session)

        await session.historyLog.replay(groupAt(session, 11), hold)
        await settled(session)

        expect(steps.map(({ index }) => index)).toEqual([11, 12, 13])
        expect(steps[0].fromCount).toBe(11)
        expect(steps[2].toCount).toBe(14)
    })

    it('R-4.11.1 A span ending in a System Action stops there, however the next Actions cascade', async () => {
        const { host, session } = await roundOver()
        const progress = groupAt(session, 18)
        expect(host.actions[19].type).toBe(ActionType.EndRound)
        expect([progress.kind, progress.lastIndex, progress.replays]).toEqual([
            'progress',
            19,
            true
        ])
        const steps = watchSteps(session)

        await session.historyLog.replay(progress, hold)
        await settled(session)

        expect(steps.map(({ index }) => index)).toEqual([18, 19])
    })

    it('R-4.12 A dawn replays all of itself and its round`s end, not the next round', async () => {
        const { session } = await dawned()
        const steps = watchSteps(session)

        await session.historyLog.replay(groupAt(session, 19), hold)
        await settled(session)

        expect(steps.map(({ index }) => index)).toEqual([19, 20, 21])
        expect(steps[0].fromCount).toBe(19)
        expect(steps[2].toCount).toBe(22)
    })

    it('It returns to the live table', async () => {
        const { host, session } = await conquered()

        await session.historyLog.replay(groupAt(session, 11), hold)
        await settled(session)

        expect(session.isViewingHistory).toBe(false)
        expect(session.historyLog.replaying).toBe(false)
        expect(session.actions).toHaveLength(host.actions.length)
    })

    it('It returns to the step it started on, if History View was open', async () => {
        const { session } = await conquered()
        await stepTo(session, groupAt(session, 11))
        await settled(session)

        await session.historyLog.replay(groupAt(session, 11), hold)
        await settled(session)

        expect(session.isViewingHistory).toBe(true)
        expect(session.currentAction?.index).toBe(13)
    })

    it('An entry the contract doesn`t list doesn`t replay', async () => {
        const { session } = await conquered()
        const hands = groupAt(session, 7)
        expect(hands.replays).toBe(false)
        const steps = watchSteps(session)

        await session.historyLog.replay(hands, hold)
        await settled(session)

        expect(steps).toEqual([])
        expect(session.isViewingHistory).toBe(false)
    })

    it('It doesn`t happen while the shared history refuses: the table is busy', async () => {
        const { session } = await conquered()
        vi.spyOn(session.history, 'isDisabled').mockReturnValue(true)
        const steps = watchSteps(session)

        expect(session.historyLog.available).toBe(false)
        await session.historyLog.replay(groupAt(session, 11), hold)
        await settled(session)

        expect(steps).toEqual([])
        expect(session.historyLog.replaying).toBe(false)
        expect(session.isViewingHistory).toBe(false)
    })

    it('While it runs the list holds still and nothing else starts', async () => {
        const { session } = await conquered()
        const { historyLog: log } = session
        const before = log.entries.map(({ id }) => id)
        const turn = groupAt(session, 11)
        const during: { ids: string[]; available: boolean; entryId?: string }[] = []
        const steps = watchSteps(session, () => {
            during.push({
                ids: log.entries.map(({ id }) => id),
                available: log.available,
                entryId: log.replayingEntryId
            })
            void log.replay(turn, hold)
        })

        await log.replay(turn, hold)
        await settled(session)

        expect(steps.map(({ index }) => index)).toEqual([11, 12, 13])
        expect(during).toHaveLength(3)
        for (const step of during) {
            expect(step).toEqual({ ids: before, available: false, entryId: turn.id })
        }
        expect(session.isViewingHistory).toBe(false)
    })

    it('A replay that fails still leaves the list thawed', async () => {
        const { session } = await conquered()
        vi.spyOn(session.history, 'replayRange').mockRejectedValue(new Error('refused'))

        await expect(session.historyLog.replay(groupAt(session, 11), hold)).rejects.toThrow(
            'refused'
        )

        expect(session.historyLog.replaying).toBe(false)
    })

    it('R-3.2 An Action arriving mid-replay leaves the live table showing it and the list thawed', async () => {
        const { host, seat, session } = await conquered()
        const next = host.order[(host.order.indexOf(seat) + 1) % host.order.length]
        expect(host.state.activePlayerIds).toEqual([next])

        const replay = session.historyLog.replay(groupAt(session, 11), { holdMs: 40 })
        await host.send(next, { type: ActionType.ForfeitCard, kind: 'tax' })
        await replay
        await settled(session)

        expect(session.historyLog.replaying).toBe(false)
        expect(session.isViewingHistory).toBe(false)
        expect(session.actions).toHaveLength(host.actions.length)
        expect(groupAt(session, 15).kind).toBe('turn')
    })
})

describe('R-X.1 Stepping back, a moment opened and a replay change nothing in the game and send nothing', () => {
    it.each([
        {
            name: 'A step back',
            press: (session: FeudumGameSession) => stepTo(session, groupAt(session, 11))
        },
        {
            name: 'A moment opened, stepped through and closed',
            press: async ({ historyLog, moments }: FeudumGameSession) => {
                for (const entry of historyLog.entries) {
                    moments.open(entry, () => {})
                    expect(moments.shown?.entry.id).toBe(
                        entry.kind === 'epoch' ? undefined : entry.id
                    )
                    moments.step('before')
                    moments.close()
                }
            }
        },
        {
            name: 'A replay',
            press: (session: FeudumGameSession) =>
                session.historyLog.replay(groupAt(session, 11), hold)
        }
    ])('$name, seen from the host and the seat`s own table', async ({ press }) => {
        const { host, seat, session } = await conquered()
        const actions = [...host.actions]
        const state = structuredClone(host.state)
        const sent = new Map(host.sent)
        const live = JSON.stringify(session.gameState)
        const apply = vi.spyOn(session, 'applyAction')

        await press(session)
        await settled(session)
        session.history.goToEnd()
        await settled(session)

        expect(host.actions).toEqual(actions)
        expect(host.state).toEqual(state)
        expect(host.sent).toEqual(sent)
        expect(apply).not.toHaveBeenCalled()
        expect(JSON.stringify(session.gameState)).toBe(live)
        expect(session.myPlayerId).toBe(seat)
    })
})

const writTurn = async () => hosted(await playWritTurn())

describe('An entry nothing was added to is handed back as it was, and so are its rows', () => {
    const groupsOf = ({ historyLog }: FeudumGameSession) => {
        const groups = historyLog.entries.filter(isHistoryGroup)
        return groups.map((entry) => ({ entry, rows: historyLog.rowsOf(entry) }))
    }

    it('through a step back and a return', async () => {
        const { session } = await roundOver()
        const before = groupsOf(session)
        expect(before.length).toBeGreaterThan(5)
        await stepTo(session, roundDivider(session, 1))
        await settled(session)
        expect(groupsOf(session).length).toBeLessThan(before.length)

        session.history.goToEnd()
        await settled(session)
        const after = groupsOf(session)
        expect(after).toHaveLength(before.length)
        after.forEach(({ entry, rows }, at) => {
            expect(entry).toBe(before[at].entry)
            expect(rows).toBe(before[at].rows)
        })
    })

    it('through an Action that arrives', async () => {
        const { host, session } = await conquered()
        const before = groupsOf(session)
        const [next] = host.state.activePlayerIds
        await host.send(next, { type: ActionType.ForfeitCard, kind: 'tax' })
        await settled(session)
        const after = groupsOf(session)
        expect(after).toHaveLength(before.length + 1)
        before.forEach(({ entry, rows }, at) => {
            expect(after[at].entry).toBe(entry)
            expect(after[at].rows).toBe(rows)
        })
    })

    it('but a record that changed under its id has a new entry and new rows', async () => {
        const { session } = await conquered()
        const before = groupsOf(session)
        const changed = before.findIndex(({ entry }) => entry.kind === 'hands')
        const [first] = before[changed].entry.actions
        const later = { ...first, createdAt: new Date(0) }
        session.actions = session.actions.map((action) => (action === first ? later : action))

        const after = groupsOf(session)
        after.forEach(({ entry, rows }, at) => {
            expect(entry === before[at].entry, entry.id).toBe(at !== changed)
            expect(rows === before[at].rows, entry.id).toBe(at !== changed)
        })
        expect(after[changed].entry.actions[0]).toBe(later)
    })

    it('S57 R-3.1 for one reader: another has rows of its own, and nobody sees a hand', async () => {
        const { host } = await roundOver()
        const session = await host.openSeat('p1')
        await settled(session)
        const { historyLog } = session
        const hands = historyLog.entries.filter(isHistoryGroup).find(({ kind }) => kind === 'hands')
        assertExists(hands, 'The hands were chosen')
        const own = historyLog.rowsOf(hands)
        const cards = ({ lines }: typeof own) => JSON.stringify(lines).includes('"kind":"card"')
        expect(cards(own)).toBe(true)

        const reader = vi.spyOn(historyLog, 'viewerId', 'get').mockReturnValue(undefined)
        expect(cards(historyLog.rowsOf(hands))).toBe(false)
        const chosen = hands.actions.find(isFinaliseHand)
        assertExists(chosen, 'A hand was chosen')
        const mine = { ...chosen, playerId: 'p1' }
        expect(session.actionName(mine, undefined)).toBe(`${session.getPlayerName('p1')} finalised`)
        expect(session.actionLine(mine, historyLog)).toBe(
            `${session.getPlayerName('p1')} finalised`
        )
        reader.mockRestore()
        expect(cards(historyLog.rowsOf(hands))).toBe(true)
    })
})

describe('R-5-H1 A replayed span shows no hidden fact to a seat that may not see it', () => {
    const Watchers = ['other', 'third', 'spectator'] as const

    it('R-3.3-H1 A real second card grows the one entry, across the AdvanceTurn it took', async () => {
        const { host, session, seat } = await writTurn()
        const turn = groupAt(session, 11)

        expect(host.actions[13]).toMatchObject({
            type: ActionType.AdvanceTurn,
            metadata: { outcome: 'second-card', turnPlayerId: seat }
        })
        expect(turn.actions.map(({ type }) => type)).toEqual([
            ActionType.Explore,
            ActionType.KeepWrits,
            ActionType.Migrate
        ])
        expect([turn.lastIndex, turn.jumpIndex, turn.replays, turn.playerId]).toEqual([
            14,
            14,
            true,
            seat
        ])
    })

    it('The drawing seat`s own replay does hold the writs, so the checks below can fail', async () => {
        const { session, drawn } = await writTurn()
        const steps = watchSteps(session)

        await session.historyLog.replay(groupAt(session, 11), hold)
        await settled(session)

        expect(steps.map(({ index }) => index)).toEqual([11, 12, 13, 14])
        expect(writsNamedIn(steps.map(({ shown }) => shown))).toEqual(
            expect.arrayContaining([...drawn])
        )
    })

    it.each(Watchers)('%s replays the same span with the writs nowhere in it', async (watcher) => {
        const table = await writTurn()
        const session = table[watcher]
        const steps = watchSteps(session)

        await session.historyLog.replay(groupAt(session, 11), hold)
        await settled(session)

        expect(steps.map(({ index }) => index)).toEqual([11, 12, 13, 14])
        const named = writsNamedIn(steps.map(({ shown }) => shown))
        for (const writId of table.drawn) {
            expect(named).not.toContain(writId)
        }
    })

    it.each(Watchers)(
        '%s stands at the span`s end with the writs nowhere on the table',
        async (watcher) => {
            const table = await writTurn()
            const session = table[watcher]

            await stepTo(session, groupAt(session, 11))
            await settled(session)

            expect(session.currentAction?.index).toBe(14)
            const named = writsNamedIn(session.gameState.dehydrate())
            for (const writId of table.drawn) {
                expect(named).not.toContain(writId)
            }
        }
    )

    it.each(Watchers)(
        '%s reads the entry through its own record, with no writ in a line',
        async (watcher) => {
            const table = await writTurn()
            const session = table[watcher]
            const turn = groupAt(session, 11)
            const lines = turn.actions.map((action) =>
                session.actionLine(action, session.historyLog)
            )

            expect(lines).toHaveLength(3)
            expect(lines.every(Boolean)).toBe(true)
            expect(writsNamedIn(turn.actions)).toEqual([])
        }
    )

    it('R-3.14-H1 An answer`s replay never shows the hand it was answered from', async () => {
        const { other, seat, third } = await conquered()
        const hands: unknown[] = []
        const steps = watchSteps(third, ({ to }) => {
            hands.push(to.getPlayerState(other).hand, to.getPlayerState(seat).hand)
        })

        await third.historyLog.replay(groupAt(third, 11), hold)
        await settled(third)

        expect(steps.map(({ index }) => index)).toEqual([11, 12, 13])
        expect(hands).toEqual(Array(6).fill(undefined))
    })
})

describe('R-X.2 The step a table stepped back stands just after', () => {
    it('five seats, a recorded game: each step ends on the Action shown, and none stands on the live table', async () => {
        const { host, next } = hosted(recordedTable())
        const session = await host.openSeat(next)
        await settled(session)
        expect(session.historyLog.step).toBeUndefined()

        await session.history.goToActionIndex(session.actions.length - 1, { exact: true })
        const seen: (readonly number[])[] = []
        for (let back = 0; back < 40; back += 1) {
            await session.history.goToPreviousAction()
            await settled(session)
            const { currentAction, historyLog } = session
            assertExists(currentAction?.index, 'It stands on an Action')
            const { step } = historyLog
            if (step) {
                expect(step.told.lastIndex).toBeLessThanOrEqual(currentAction.index)
                seen.push(step.told.actions.map(({ index }) => index ?? -1))
                for (const action of step.told.actions) {
                    expect(action.index).toBeLessThanOrEqual(currentAction.index)
                }
            }
        }
        expect(seen.length).toBeGreaterThan(20)

        session.history.goToEnd()
        await settled(session)
        expect(session.historyLog.step).toBeUndefined()
    })

    it('on its way from the live table none is told or marked, whichever way it goes in', async () => {
        const { host, next } = hosted(recordedTable())
        const session = await host.openSeat(next)
        await settled(session)
        const { history, historyLog } = session
        const turn = historyLog.entries.filter(isHistoryGroup).at(5)
        assertExists(turn, 'The game has turns')
        const ways = [
            ['to an entry', () => stepTo(session, turn)],
            ['one step back', () => history.goToPreviousAction()],
            ['a turn back', () => history.goToPlayersPreviousTurn(next)],
            ['to the start', () => history.goToBeginning()]
        ] as const
        const seen: unknown[] = []
        watchSteps(session, () =>
            seen.push([historyLog.step?.told.id, session.stepPicture, historyLog.markedId])
        )
        for (const [way, goIn] of ways) {
            history.goToEnd()
            await settled(session)
            seen.length = 0
            await goIn()
            await settled(session)
            expect(seen, way).toEqual([[undefined, undefined, undefined]])
            expect(session.isViewingHistory, way).toBe(true)
        }
    })

    it('from one step to another, and back to the live table, the step left stays till the next stands', async () => {
        const { host, next } = hosted(recordedTable())
        const session = await host.openSeat(next)
        await settled(session)
        const { history, historyLog } = session
        const [earlier, later] = historyLog.entries
            .filter(isHistoryGroup)
            .filter(({ kind }) => kind === 'turn')
            .slice(-2)
        await stepTo(session, later)
        await settled(session)
        const left = historyLog.step?.told.id
        expect(left).toBeDefined()
        const seen: (string | undefined)[] = []
        watchSteps(session, () => seen.push(historyLog.step?.told.id))
        await stepTo(session, earlier)
        await settled(session)
        const stood = historyLog.step?.told.id
        expect(stood).not.toBe(left)
        history.goToEnd()
        await settled(session)
        expect(seen).toEqual([left, stood])
        expect(historyLog.step).toBeUndefined()
    })
})
