import { afterEach, describe, expect, it } from 'vitest'
import { recordedTable } from '$lib/testing/recordedGame.js'
import { stepTo } from '$lib/testing/sessionSteps.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'

let host: FeudumHost | undefined

afterEach(() => {
    host?.close()
    host = undefined
})

describe('Contract, Game log and history: a whole game walked entry by entry', () => {
    it('each goes to its last Action, a round to its start, and the state, the panels and the list are that moment’s', async () => {
        host = recordedTable().host
        const screen = await host.openHotseat()
        const live = screen.historyLog.entries
        const pressed = live.filter((entry) => entry.kind !== 'epoch')
        expect(pressed.length).toBeGreaterThan(100)
        // The host's own table, taken back Action by Action, is what each entry must show. Each
        // press is made from the entry after it, whose table still has this one in its list.
        for (const entry of pressed.toReversed()) {
            host.takeBackUnheard(entry.jumpIndex + 1)
            const moment = host.state
            screen.moments.open(entry, () => {})
            expect(screen.moments.shown?.entry.id).toBe(entry.id)
            expect(screen.moments.shown?.state.dehydrate()).toEqual(moment)
            await stepTo(screen, entry)
            await settled(screen)

            expect(screen.currentAction?.index).toBe(entry.jumpIndex)
            expect(screen.gameState.dehydrate()).toEqual(moment)
            for (const { playerId, score } of moment.players) {
                expect(screen.seatPanel(playerId).ribbon.score).toBe(score)
            }
            const shown = screen.historyLog.entries
            expect(shown.map(({ id }) => id)).toEqual(
                live.slice(0, live.indexOf(entry) + 1).map(({ id }) => id)
            )
            expect(screen.historyLog.markedId).toBe(entry.id)
        }
    }, 120_000)
})
