import { flushSync } from 'svelte'
import { assertExists } from '@tabletop/common'
import {
    ActionType,
    GuildIds,
    locationKindOf,
    regionOf,
    type ActionCardKind,
    type SpaceId
} from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { rowLabels } from '$lib/testing/actionPanelView.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { declineTarget, lastByUser, pressTarget, undo } from '$lib/testing/sessionSteps.js'
import {
    chipOf,
    declinesOf,
    roleOf,
    spaceTarget,
    stackTarget,
    type BoardTarget
} from './boardOffer.js'
import type { FeudumGameSession } from './session.svelte.js'

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

async function opened(name: string) {
    const table = await fixtureNamed(name).build()
    host = table.host
    return { ...table, session: await table.host.openSeat(table.seat) }
}

async function play(session: FeudumGameSession, kind: ActionCardKind) {
    await session.playFromHand(kind)
    flushSync()
    await settled(session)
}

function litSpaces(session: FeudumGameSession): BoardTarget[] {
    return [...session.boardOffer.targets]
        .filter(([, { role }]) => role === 'lit')
        .map(([target]) => target)
}

async function pressChoice(session: FeudumGameSession, label: string) {
    const choice = session.boardPopup?.choices.find((each) => each.label === label)
    assertExists(choice, `The popup offers ${label}`)
    await session.pressPopupChoice(choice)
    flushSync()
    await settled(session)
}

function ruledBy(session: FeudumGameSession, seat: string, kind: string): SpaceId {
    const state = session.gameState
    const spaceId = state
        .ruledSpaceIds(seat)
        .find((id) => locationKindOf(state.spaces[id].location) === kind)
    assertExists(spaceId, `The seat rules a ${kind}`)
    return spaceId
}

describe('Improve and Tend Landscape share one pick on the card', () => {
    it('R-3.9.1, R-3.9.3 both open: the farm and the serf space light together, with no mode rows', async () => {
        const { session, seat } = await opened('cards-improve-or-tend')
        await play(session, 'improve')
        const farm = spaceTarget(ruledBy(session, seat, 'farm'))
        const serf = spaceTarget('space.forest.2')
        expect(litSpaces(session).toSorted()).toEqual([farm, serf].toSorted())
        expect(rowLabels(session.actionPanel, 'modes')).toEqual([])
        expect(session.turnPanel?.onCard).toBe(true)
        expect(chipOf(session.boardOffer, farm)?.art).toEqual([
            { kind: 'good', good: 'iron' },
            { kind: 'step' },
            { kind: 'disc', location: 'town' }
        ])
        expect(chipOf(session.boardOffer, serf)?.art).toEqual([{ kind: 'good', good: 'wood' }])
    })

    it('R-3.9.3 a serf space opens the tiles, landscape side up, with the wood on the tab', async () => {
        const { session } = await opened('cards-improve-or-tend')
        await play(session, 'improve')
        const serf = spaceTarget('space.forest.2')
        await pressTarget(session, serf)
        const popup = session.boardPopup
        expect(popup?.anchor).toBe(serf)
        expect(popup?.pictures).toBe(true)
        expect(popup?.cost).toEqual([{ kind: 'good', good: 'wood', count: 1 }])
        expect(popup?.columns).toBe(2)
        expect(popup?.choices.map(({ art }) => art?.kind)).toEqual(['tile', 'tile'])
        expect(popup?.choices.every(({ art }) => art?.kind === 'tile' && art.landscape)).toBe(true)
        await session.pressBoardTarget(serf)
        flushSync()
        expect(session.boardPopup).toBeUndefined()
        expect(roleOf(session.boardOffer, serf)).toBe('lit')
    })

    it('R-4.3.4 a tile pick previews the fill; the Collect chip sends collecting', async () => {
        const { session, seat, host: table } = await opened('cards-improve-or-tend')
        await play(session, 'improve')
        const sentBefore = (table.sent.get(seat) ?? []).length
        const serf = spaceTarget('space.forest.2')
        await pressTarget(session, serf)
        const orchard = session.boardPopup?.choices.find(
            ({ art }) => art?.kind === 'tile' && art.landscape === 'orchard'
        )
        assertExists(orchard, 'An orchard tile is offered')
        await session.pressPopupChoice(orchard)
        flushSync()
        expect(session.boardPopup).toBeUndefined()
        expect(session.turnPanel?.flow?.landscape).toMatchObject({
            spaceId: 'space.forest.2',
            landscape: 'orchard',
            filled: 3
        })
        expect(litSpaces(session)).toEqual([serf])
        expect(chipOf(session.boardOffer, serf)).toMatchObject({
            label: 'Collect 3 food · 1 to the ruler',
            art: [{ kind: 'good', good: 'food', count: 2 }]
        })
        expect(declinesOf(session.boardOffer, serf)).toBe(true)
        expect(table.sent.get(seat) ?? []).toHaveLength(sentBefore)
        await pressTarget(session, serf)
        await settled(session)
        expect(lastByUser({ host: table })).toMatchObject({
            type: ActionType.TendLandscape,
            spaceId: 'space.forest.2',
            collect: true
        })
    })

    it('R-4.3.4 the cross beside the Collect chip sends leaving it', async () => {
        const { session, host: table } = await opened('cards-improve-or-tend')
        await play(session, 'improve')
        const serf = spaceTarget('space.forest.2')
        await pressTarget(session, serf)
        const [first] = session.boardPopup?.choices ?? []
        assertExists(first, 'A tile is offered')
        await session.pressPopupChoice(first)
        flushSync()
        await declineTarget(session, serf)
        await settled(session)
        expect(lastByUser({ host: table })).toMatchObject({
            type: ActionType.TendLandscape,
            collect: false
        })
    })

    it.each([
        ['the Collect chip sends collecting', true],
        ['the cross sends leaving it', false]
    ] as const)(
        'R-4.3.4 with one tile the popup still offers it; then %s',
        async (_title, collect) => {
            const { session, seat, host: table } = await opened('cards-tend-one-tile')
            await play(session, 'improve')
            const serf = spaceTarget('space.forest.2')
            expect(session.turn.value('tile')).toBeUndefined()
            await pressTarget(session, serf)
            const tiles = session.boardPopup?.choices ?? []
            expect(tiles).toHaveLength(1)
            const [orchard] = tiles
            assertExists(orchard, 'The one tile is offered')
            await session.pressPopupChoice(orchard)
            flushSync()
            expect(session.turn.entry('tile')?.source).toBe('manual')
            const before = (table.sent.get(seat) ?? []).length
            if (collect) {
                await pressTarget(session, serf)
            } else {
                await declineTarget(session, serf)
            }
            await settled(session)
            expect((table.sent.get(seat) ?? []).length).toBeGreaterThan(before)
            expect(lastByUser({ host: table })).toMatchObject({
                type: ActionType.TendLandscape,
                spaceId: 'space.forest.2',
                collect
            })
        }
    )

    it('R-3.9.1, R-3.9-H1 a farm opens its two town discs with their backs, the iron on the tab; a pick sends', async () => {
        const { session, seat, host: table } = await opened('cards-improve-farm')
        await play(session, 'improve')
        const farm = spaceTarget(ruledBy(session, seat, 'farm'))
        await pressTarget(session, farm)
        const popup = session.boardPopup
        expect(popup?.heading).toBeUndefined()
        expect(popup?.pictures).toBe(true)
        expect(popup?.cost).toEqual([{ kind: 'good', good: 'iron', count: 1 }])
        expect(popup?.columns).toBe(2)
        expect(popup?.choices.map(({ art }) => art)).toEqual([
            { kind: 'disc', location: 'town', back: 'farm' },
            { kind: 'disc', location: 'town', back: 'outpost' }
        ])
        await pressChoice(session, 'Town disc, back: farm')
        expect(lastByUser({ host: table })).toMatchObject({ type: ActionType.Improve })
        expect(session.turnPanel?.primary).toBeUndefined()
    })

    it('R-3.9.1 a town opens the six feudum discs, the seal on the tab; a pick sends, taking the tile', async () => {
        const { session, seat, host: table } = await opened('cards-improve-town')
        await play(session, 'improve')
        const town = spaceTarget(ruledBy(session, seat, 'town'))
        expect(chipOf(session.boardOffer, town)?.art).toEqual([
            { kind: 'seal' },
            { kind: 'step' },
            { kind: 'disc', location: 'feudum' }
        ])
        await pressTarget(session, town)
        const popup = session.boardPopup
        expect(popup?.cost).toEqual([{ kind: 'seal', count: 1 }])
        expect(popup?.columns).toBe(3)
        expect(popup?.choices.map(({ art }) => art)).toEqual(
            GuildIds.map((guild) => ({
                kind: 'disc',
                location: 'feudum',
                guild
            }))
        )
        await pressChoice(session, 'Noble feudum')
        expect(lastByUser({ host: table })).toMatchObject({
            type: ActionType.Improve,
            feudumGuild: 'noble'
        })
        expect(session.gameState.getPlayerState(seat).regionTiles).toHaveLength(1)
    })

    it('R-4.3-H1 a prohibited tile: the earlier stacks light with a 0 badge; a press sends', async () => {
        const { session, seat, host: table } = await opened('cards-tile-gone-epoch-3')
        await play(session, 'improve')
        const town = ruledBy(session, seat, 'town')
        await pressTarget(session, spaceTarget(town))
        await pressChoice(session, 'Monk feudum')
        const stacks = litSpaces(session)
        expect(stacks.length).toBeGreaterThan(1)
        expect(stacks.every((target) => target.startsWith('stack:'))).toBe(true)
        expect(stacks).not.toContain(stackTarget(regionOf(town)))
        for (const stack of stacks) {
            expect(chipOf(session.boardOffer, stack)).toMatchObject({
                label: 'no vp',
                tone: 'cost-tab',
                art: [{ kind: 'badge', count: 0 }]
            })
        }
        expect(rowLabels(session.actionPanel)).toEqual([])
        expect(session.actionPanel.blocks.some(({ kind }) => kind === 'line')).toBe(false)
        await pressTarget(session, stacks[0])
        await settled(session)
        expect(lastByUser({ host: table })).toMatchObject({
            type: ActionType.Improve,
            fallbackRegion: stacks[0].replace('stack:', '')
        })
    })

    it('R-3.9.1 Undo from the popup closes it and keeps the card played', async () => {
        const { session, seat } = await opened('cards-improve-town')
        await play(session, 'improve')
        await pressTarget(session, spaceTarget(ruledBy(session, seat, 'town')))
        expect(session.boardPopup).toBeDefined()
        await undo(session)
        expect(session.boardPopup).toBeUndefined()
        expect(session.turnPanel?.slot).toEqual(['improve'])
    })
})
