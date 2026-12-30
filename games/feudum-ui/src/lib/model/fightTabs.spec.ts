import { addPawn, buildFeudum, giveMonster } from '@tabletop/feudum/testing'
import { assertExists } from '@tabletop/common'
import {
    conquerOffers,
    HydratedFeudumGameState,
    starveOffers,
    type SpaceId
} from '@tabletop/feudum'
import { flushSync } from 'svelte'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FeudumHost, settled } from '$lib/testing/sessionHarness.js'
import { atPlayingCards, emptySpaces } from '$lib/testing/turnTable.js'
import { markerTarget, monsterTarget, pawnTarget } from './boardOffer.js'
import { conquerTabs, standingTabs, StarveTab } from './fightTabs.js'

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

const nameOf = (playerId: string) => `Seat ${playerId}`

interface Stage {
    readonly state: HydratedFeudumGameState
    readonly seat: string
    readonly other: string
    readonly at: SpaceId
    readonly far: SpaceId
}

async function table(arrange: (stage: Stage) => void) {
    const turn = await atPlayingCards(['conquer', 'tax', 'move'], {})
    host = turn.host
    const { seat, other } = turn
    const [at, far] = emptySpaces(new HydratedFeudumGameState(turn.host.state), 'farm')
    assertExists(at, 'A free farm')
    assertExists(far, 'Another')
    turn.host.edit((state) => {
        for (const pawn of state.players.flatMap(({ pawns }) => pawns)) {
            delete pawn.spaceId
        }
        arrange({ state, seat, other, at, far })
        state.recomputeRanks()
    })
    return { session: await turn.host.openSeat(seat), seat, other, at, far }
}

const firstArt = (art: readonly { readonly kind: string }[] | undefined) => art?.[0]

describe('R-3.13.1 Contract, Pick conventions: the tab on a target', () => {
    it('two targets each start with their own picture and are called by their own names', async () => {
        const { session, seat, other } = await table(({ state, seat, other, at, far }) => {
            addPawn(state, seat, 'knight', at)
            addPawn(state, other, 'monk', at)
            buildFeudum(state, other, at)
            addPawn(state, seat, 'knight', far)
            giveMonster(state, other, 'behemoth', far)
        })
        const state = session.gameState
        const tabs = conquerTabs(state, conquerOffers(state, seat), nameOf)
        expect(tabs.map(({ note }) => firstArt(note.art))).toMatchObject([
            { kind: 'target', piece: { kind: 'pawn', playerId: other, character: 'monk' } },
            { kind: 'target', piece: { kind: 'feudum' } },
            { kind: 'target', piece: { kind: 'monster', monster: 'behemoth', playerId: other } }
        ])
        const owner = nameOf(other)
        expect(tabs.map(({ note }) => note.label.split(':')[0])).toEqual([
            `Conquer ${owner}'s monk`,
            `Conquer ${owner}'s feudum`,
            `Conquer ${owner}'s behemoth`
        ])
    })

    it('one target alone has no picture', async () => {
        const { session, seat } = await table(({ state, seat, other, at }) => {
            addPawn(state, seat, 'knight', at)
            addPawn(state, other, 'monk', at)
        })
        const state = session.gameState
        const [tab, ...more] = conquerTabs(state, conquerOffers(state, seat), nameOf)
        expect(more).toEqual([])
        assertExists(tab, 'R-3.13.1 Its tab')
        expect(tab.note.art?.map(({ kind }) => kind)).toEqual(['seatDisc', 'swords', 'shield'])
        expect(tab.note.label).toMatch(/^Conquer: attack \d+ against defence \d+$/)
    })

    it('once one is picked, the other keeps its tab and its picture', async () => {
        const { session, other, at } = await table(({ state, seat, other, at }) => {
            addPawn(state, seat, 'knight', at)
            addPawn(state, other, 'monk', at)
            giveMonster(state, other, 'behemoth', at)
        })
        session.pressTurnCard('conquer')
        flushSync()
        const pawn = session.gameState
            .getPlayerState(other)
            .pawns.find(({ spaceId }) => spaceId === at)
        assertExists(pawn, 'The defender stands there')
        const picked = pawnTarget(other, pawn.n)
        await session.pressTurnTarget(picked)
        flushSync()
        const { targets } = session.boardOffer
        expect(targets.get(picked)?.chip).toBeUndefined()
        expect(firstArt(targets.get(monsterTarget('behemoth'))?.chip?.art)).toMatchObject({
            kind: 'target',
            piece: { kind: 'monster', monster: 'behemoth' }
        })
    })
})

describe('R-3.13.1, R-3.13.2 the tabs as the State alone tells them', () => {
    it('they are the tabs the card offers, and the same once it is sent', async () => {
        const { session, seat, other, at, far } = await table(({ state, seat, other, at, far }) => {
            addPawn(state, seat, 'knight', at)
            addPawn(state, seat, 'noble', far)
            addPawn(state, other, 'knight', at)
            buildFeudum(state, other, at)
            giveMonster(state, other, 'behemoth', far)
            state.spaces[far].serf = { playerId: other }
        })
        const { gameState: before } = session
        const read = standingTabs(before, seat)
        expect(read).toEqual([
            ...conquerTabs(before, conquerOffers(before, seat), (playerId) => playerId),
            ...starveOffers(before, seat).map(({ spaceId, targetPlayerId, role }) => ({
                target: markerTarget(spaceId, targetPlayerId, role),
                note: StarveTab,
                dashed: true
            }))
        ])
        expect(read.map(({ target }) => target)).toContain(markerTarget(far, other, 'serf'))
        session.pressTurnCard('conquer')
        flushSync()
        await session.pressTurnTarget(`feudum:${at}`)
        flushSync()
        await session.sendFight()
        await settled(session)
        expect(session.gameState.flow.combat).toBeDefined()
        expect(standingTabs(session.gameState, seat)).toEqual(read)
    })
})
