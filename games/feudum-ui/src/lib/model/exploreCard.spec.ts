import { flushSync } from 'svelte'
import { assertExists } from '@tabletop/common'
import { ActionType, keepWritsOffer, type ActionCardKind } from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { primaryLabels } from '$lib/testing/actionPanelView.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { lastByUser } from '$lib/testing/sessionSteps.js'
import type { FeudumGameSession } from './session.svelte.js'
import { writName } from './writLabels.js'

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

async function explored(name: string) {
    const table = await fixtureNamed(name).build()
    host = table.host
    const session = await table.host.openSeat(table.seat)
    await play(session, 'explore')
    return { ...table, session }
}

async function play(session: FeudumGameSession, kind: ActionCardKind) {
    await session.playFromHand(kind)
    flushSync()
    await settled(session)
}

function fan(session: FeudumGameSession) {
    const shown = session.writFan
    assertExists(shown, 'The drawn writs are dealt over the map')
    return shown
}

async function pressWrit(session: FeudumGameSession, at: number) {
    const writ = fan(session).writs[at]
    assertExists(writ, `The fan holds a writ ${at}`)
    await session.pressWrit(writ.writId)
    flushSync()
    await settled(session)
    return writ.writId
}

describe('R-3.10 Explore: the card press draws', () => {
    it('the card press sends Explore at once, with no confirm; Undo is not offered after it', async () => {
        const { session, host: table } = await explored('cards-explore-no-iron')
        expect(lastByUser({ host: table })).toMatchObject({
            type: ActionType.Explore,
            revealsInfo: true
        })
        expect(session.undoableAction).toBeUndefined()
        expect(session.playedControls).toBeUndefined()
    })

    it('R-4.4.1 the drawn writs deal face up over the map; the panel holds no rows or primary', async () => {
        const { session, seat } = await explored('cards-explore-no-iron')
        const offer = keepWritsOffer(session.gameState, seat)
        assertExists(offer, 'The draw waits on the keep')
        const shown = fan(session)
        expect(shown.card).toBe('explore')
        expect(shown.writs).toEqual(
            offer.drawn.map((writId) => ({
                writId,
                label: writName(writId),
                picked: false,
                at: 'over'
            }))
        )
        expect(shown.shovels).toBeUndefined()
        expect(primaryLabels(session.actionPanel)).toEqual([])
        expect(session.actionPanel.blocks.filter(({ stands }) => stands === 'tray')).toEqual([])
    })

    it('R-4.4.1 without Shovels & Swords a writ press keeps it and sends', async () => {
        const { session, host: table } = await explored('cards-explore-no-iron')
        const writId = await pressWrit(session, 1)
        expect(lastByUser({ host: table })).toMatchObject({
            type: ActionType.KeepWrits,
            keep: [writId]
        })
        expect(lastByUser({ host: table })).not.toHaveProperty('shovelsAndSwords')
        expect(session.writFan).toBeUndefined()
    })

    it('Contract, Playing a card: the writs have their places over the map while they are dealt, unseen, to the drawer alone', async () => {
        const { host: table, seat } = await fixtureNamed('cards-explore-no-iron').build()
        host = table
        const other = table.state.players.find(({ playerId }) => playerId !== seat)
        assertExists(other, 'The table has another seat')
        const session = await table.openSeat(seat)
        const watcher = await table.openSeat(other.playerId)
        const during: { mine: FeudumGameSession['writsOver']; theirs: number; dark: boolean }[] = []
        const fly = session.flightAnimator.play.bind(session.flightAnimator)
        vi.spyOn(session.flightAnimator, 'play').mockImplementation(async (...args) => {
            during.push({
                mine: session.writsOver,
                theirs: watcher.writsOver.length,
                dark: session.mapVeiled
            })
            await fly(...args)
        })
        await play(session, 'explore')
        const [dealt] = during
        const shown = session.writsOver
        expect(shown).toHaveLength(3)
        expect(shown.every(({ unseen }) => !unseen)).toBe(true)
        expect(dealt).toEqual({
            mine: shown.map((writ) => ({ ...writ, unseen: true })),
            theirs: 0,
            dark: true
        })
        expect(session.mapVeiled).toBe(true)
        expect(watcher.mapVeiled).toBe(false)
    })

    it('Contract, Animation plan: the press that sends leaves the writs over the map, for the flights to take', async () => {
        const { session } = await explored('cards-explore-no-iron')
        const { writId } = fan(session).writs[1]
        const sent = session.pressWrit(writId)
        expect(fan(session).writs.map(({ at }) => at)).toEqual(['over', 'over', 'over'])
        await sent
        await settled(session)
        expect(session.writFan).toBeUndefined()
    })

    it('another seat sees no fan', async () => {
        const { host: table, seat } = await explored('cards-explore-no-iron')
        const other = table.state.players.find(({ playerId }) => playerId !== seat)
        assertExists(other, 'The table has another seat')
        const watcher = await table.openSeat(other.playerId)
        expect(watcher.writFan).toBeUndefined()
    })
})

describe('R-3.10.2 Shovels & Swords: a chip and its cross on the played card', () => {
    it('the chip and its cross stand only once the keep is full; the writ press stages it', async () => {
        const { session, host: table } = await explored('cards-explore')
        const before = table.actions.length
        expect(fan(session).shovels).toBeUndefined()
        expect(session.playedControls).toBeUndefined()
        await pressWrit(session, 0)
        expect(table.actions.length).toBe(before)
        const shovels = fan(session).shovels
        assertExists(shovels, 'Shovels & Swords is offered')
        expect(shovels.art).toEqual([{ kind: 'good', good: 'iron' }])
        expect(shovels.label).toBe('Keep, then Shovels & Swords · 1 iron · draw 2 more')
        expect(session.playedControls).toEqual({ shovels })
    })

    it('the kept writ goes to the hand’s row and the others into the card; Undo lays them all over the map again', async () => {
        const { session } = await explored('cards-explore')
        await pressWrit(session, 1)
        expect(fan(session).writs.map(({ at }) => at)).toEqual(['card', 'kept', 'card'])
        await session.undo()
        flushSync()
        expect(fan(session).writs.map(({ at }) => at)).toEqual(['over', 'over', 'over'])
    })

    it('the chip sends the keep with Shovels & Swords', async () => {
        const { session, host: table } = await explored('cards-explore')
        const writId = await pressWrit(session, 2)
        await session.pressShovels()
        await settled(session)
        expect(lastByUser({ host: table })).toMatchObject({
            type: ActionType.KeepWrits,
            keep: [writId],
            shovelsAndSwords: true,
            revealsInfo: true
        })
    })

    it('the cross sends the keep alone', async () => {
        const { session, host: table } = await explored('cards-explore')
        const writId = await pressWrit(session, 0)
        await session.declineShovels()
        await settled(session)
        expect(lastByUser({ host: table })).toMatchObject({
            type: ActionType.KeepWrits,
            keep: [writId]
        })
        expect(lastByUser({ host: table })).not.toHaveProperty('shovelsAndSwords')
    })

    it('a kept writ pressed again is put back; Undo takes the keep back too', async () => {
        const { session } = await explored('cards-explore')
        const writId = await pressWrit(session, 0)
        await pressWrit(session, 0)
        expect(fan(session).writs.find((writ) => writ.writId === writId)?.picked).toBe(false)
        await pressWrit(session, 1)
        await session.undo()
        flushSync()
        expect(fan(session).writs.every(({ picked }) => !picked)).toBe(true)
    })
})
