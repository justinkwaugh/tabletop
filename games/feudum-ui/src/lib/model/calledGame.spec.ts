// @vitest-environment node
import { render } from 'svelte/server'
import { afterEach, describe, expect, it } from 'vitest'
import { GameClientCapability } from '@tabletop/common'
import { UiDefinition } from '$lib/definitions/definition.js'
import { callTheGame } from '$lib/testing/callTheGame.js'
import HistoryOnTable from '$lib/testing/HistoryOnTable.svelte'
import { FeudumHost, settled } from '$lib/testing/sessionHarness.js'
import { atPlayingCards } from '$lib/testing/turnTable.js'

let host: FeudumHost | undefined

afterEach(() => {
    host?.close()
    host = undefined
})

describe('a called game', () => {
    it('lets players concede or call a game, and a stalled game end', () => {
        expect(UiDefinition.info.clientCapabilities).toContain(GameClientCapability.CalledGames)
    })

    it('ends the action panel with the call, in place of the turn it interrupted', async () => {
        host = new FeudumHost(3)
        callTheGame(host, 'p2')
        const session = await host.openSeat('p1')
        await settled(session)

        expect(session.gameCall).toMatchObject({ declaredWinnerId: 'p2' })
        expect(session.actionPanel.blocks).toEqual([{ kind: 'called-game' }])
    })

    it.each([
        ['the winner the players named', 'p2', ['p2']],
        ['nobody where they named none', undefined, []]
    ])('has no end table, and the band names %s', async (_whom, winnerId, named) => {
        host = new FeudumHost(3)
        host.edit((state) => {
            state.getPlayerState('p3').score = 40
        })
        callTheGame(host, winnerId)
        const session = await host.openSeat('p1')
        await settled(session)
        expect(session.gameEnd).toBeUndefined()
        expect(session.endWinners).toEqual(named)
    })

    it('waits on no seat once it is over', async () => {
        const { host: table, seat, other } = await atPlayingCards(['tax', 'move'])
        host = table
        const before = await table.openSeat(other)
        await settled(before)
        expect(before.bandWaiting).toEqual([seat])

        callTheGame(table, seat)
        const session = await table.openSeat(other)
        await settled(session)
        expect(session.gameState.result).toBeDefined()
        expect(session.bandWaiting).toBeUndefined()
    })

    const logOf = (session: Parameters<typeof settled>[0]) =>
        render(HistoryOnTable, { props: { session } }).body
    const entryIn = (session: Parameters<typeof settled>[0]) => {
        const body = logOf(session)
        expect(body.match(/data-history-entry=/g)).toHaveLength(1)
        const [entry] = body.slice(body.indexOf('<section')).split('</section>')
        return entry
    }
    const wordsOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
    const namesOf = (html: string) =>
        [...html.matchAll(/aria-label="([^"]*)"/g)].map(([, name]) => name)
    const count = (html: string, part: string) => html.split(part).length - 1

    it.each([
        ['with a winner named', 'p2', 'The game was called; Player 2 wins.', 1],
        ['with none', undefined, 'The game was called with no winner.', 0]
    ])(
        "R-X.1 has its own entry in the log, %s: the seats' dots, named by its sentence",
        async (_how, winnerId, sentence, laurels) => {
            host = new FeudumHost(3)
            callTheGame(host, winnerId)
            const session = await host.openSeat('p1')
            await settled(session)
            const entry = entryIn(session)
            expect(namesOf(entry)).toContain(sentence)
            expect(namesOf(entry)).toContain('The game has ended')
            expect(count(entry, 'data-seat-dot')).toBe(3)
            expect(count(entry, 'data-score-leader')).toBe(laurels)
            expect(entry).not.toContain('data-score-number')
            expect(wordsOf(logOf(session))).not.toMatch(/ended|called|wins/)
        }
    )
})
