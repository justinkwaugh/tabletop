import { assertExists } from '@tabletop/common'
import {
    ActionCards,
    ActionType,
    FeudumRuntime,
    placeMarker,
    Spaces,
    type ActionCardKind
} from '@tabletop/feudum'
import { flushSync } from 'svelte'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import {
    hydrated,
    pickCard,
    pressTarget,
    pressTile,
    tilePays,
    tilesGlowing,
    undo
} from '$lib/testing/sessionSteps.js'
import { emptySpace, ruleTown } from '$lib/testing/turnTable.js'
import { SpaceRingFrame, spaceGeometry } from '$lib/utils/boardGeometry.js'
import { spaceTarget, type BoardTarget } from './boardOffer.js'
import { boxAround, overlapOf, squareAround } from './boxes.js'
import { chipLayout } from './chipLayout.js'
import type { FeudumGameSession } from './session.svelte.js'
import { mapChips, type PlacedChip } from './spaceChips.js'

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

async function open(name: string) {
    const built = await fixtureNamed(name).build()
    host = built.host
    const { seat } = built
    const session = await built.host.openSeat(seat)
    const { regionTiles } = hydrated(built.host.state).getPlayerState(seat)
    return {
        host: built.host,
        seat,
        session,
        tiles: [...regionTiles],
        sent: () => built.host.sent.get(seat) ?? []
    }
}

const isSpace = (target: BoardTarget) => target.startsWith('space:')

function litSpaces(session: FeudumGameSession): readonly BoardTarget[] {
    return [...session.boardOffer.targets.entries()].flatMap(([target, { role }]) =>
        isSpace(target) && (role === 'lit' || role === 'picked') ? [target] : []
    )
}

function firstLit(session: FeudumGameSession): BoardTarget {
    const [target] = litSpaces(session)
    assertExists(target, 'A space is lit')
    return target
}

const owedAt = (session: FeudumGameSession, target: BoardTarget) =>
    session.boardOffer.targets.get(target)?.owed?.label

async function pressPopup(session: FeudumGameSession, at = 0): Promise<void> {
    const choice = session.boardPopup?.choices[at]
    assertExists(choice, 'The popup has a choice')
    await session.pressPopupChoice(choice)
    flushSync()
    await settled(session)
}

async function pressThrough(session: FeudumGameSession): Promise<void> {
    for (let press = 0; press < 4 && session.boardPopup; press += 1) {
        await pressPopup(session)
    }
}

const spaceIdOf = (target: BoardTarget) => target.replace('space:', '')

describe('R-3.9.1, R-4.3-H3 Improve short of its good', () => {
    it('the place is lit; pressed, it keeps its chip, its good is owed on a tab of its own and the tiles glow', async () => {
        const { session, tiles, sent } = await open('improve-short-two-tiles')
        pickCard(session, 'improve')
        expect(tilesGlowing(session)).toEqual([])
        const target = firstLit(session)
        const chip = session.boardOffer.targets.get(target)?.chip
        expect(chip?.label).toMatch(/iron/)
        expect(owedAt(session, target)).toBeUndefined()

        await pressTarget(session, target)
        expect(session.boardOffer.targets.get(target)?.chip).toEqual(chip)
        expect(owedAt(session, target)).toBe('1 iron, short')
        expect(session.boardPopup).toBeUndefined()
        expect(session.pickFrame).toMatchObject({ popupAnchor: target, owes: true })
        expect(tilesGlowing(session)).toEqual(tiles)
        expect(sent()).toEqual([])
    })

    it('one tile pays, the usual presses send one Improve with it, and no tile is spent at will', async () => {
        const { session, tiles, sent } = await open('improve-short-two-tiles')
        pickCard(session, 'improve')
        const target = firstLit(session)
        await pressTarget(session, target)
        await pressTile(session, tiles[1])
        expect(owedAt(session, target)).toBeUndefined()
        expect(session.boardPopup?.cost).toEqual([{ kind: 'good', good: 'iron', count: 1 }])
        expect(session.pickFrame?.popupAnchor).toBe(target)
        expect(session.pickFrame?.owes).toBeUndefined()
        expect(tilePays(session, tiles[1])?.brings).toBe('iron')
        await pressThrough(session)
        expect(sent()).toHaveLength(1)
        expect(sent()[0]).toMatchObject({
            type: ActionType.Improve,
            spaceId: spaceIdOf(target),
            wildTiles: [{ tileId: tiles[1], good: 'iron' }]
        })
    })

    it('with nothing left to ask, the press on the tile sends', async () => {
        const { session, tiles, sent } = await open('improve-short-lone-disc')
        pickCard(session, 'improve')
        await pressTarget(session, firstLit(session))
        await pressTile(session, tiles[0])
        expect(sent()).toHaveLength(1)
        expect(sent()[0]).toMatchObject({
            type: ActionType.Improve,
            wildTiles: [{ tileId: tiles[0], good: 'iron' }]
        })
    })

    it('Undo and a press on the tile that paid each take it back, and the place still asks', async () => {
        const { session, tiles, sent } = await open('improve-short-two-tiles')
        pickCard(session, 'improve')
        const target = firstLit(session)
        await pressTarget(session, target)
        await pressTile(session, tiles[0])
        await undo(session)
        expect(owedAt(session, target)).toBe('1 iron, short')
        await pressTile(session, tiles[0])
        await pressTile(session, tiles[0])
        expect(owedAt(session, target)).toBe('1 iron, short')
        expect(tilesGlowing(session)).toEqual(tiles)
        await undo(session)
        expect(tilesGlowing(session)).toEqual([])
        expect(sent()).toEqual([])
    })

    it('a place paid in hand is lit with those that are short, and asks no tile', async () => {
        const { session, sent } = await open('improve-short-some')
        pickCard(session, 'improve')
        const lit = litSpaces(session)
        expect(lit).toHaveLength(4)
        const asks: (string | undefined)[] = []
        for (const target of lit) {
            const wood = session.boardOffer.targets.get(target)?.chip?.label.includes('wood')
            if (wood) {
                continue
            }
            await pressTarget(session, target)
            asks.push(owedAt(session, target))
        }
        expect(asks).toEqual(['1 iron, short', '1 iron, short', '1 iron, short'])
        const inHand = lit.find((target) =>
            session.boardOffer.targets.get(target)?.chip?.label.includes('wood')
        )
        assertExists(inHand, 'The outpost is lit')
        await pressTarget(session, inHand)
        await settled(session)
        expect(tilesGlowing(session)).toEqual([])
        await pressThrough(session)
        expect(sent()).toHaveLength(1)
        expect(sent()[0]).toMatchObject({ type: ActionType.Improve, spaceId: spaceIdOf(inHand) })
        expect(sent()[0]).not.toHaveProperty('wildTiles')
    })

    it.each(['improve-short-no-tile', 'improve-short-no-iron'])(
        '%s: refused as it was, nothing lit',
        async (name) => {
            const { session } = await open(name)
            pickCard(session, 'improve')
            expect(litSpaces(session)).toEqual([])
            expect(tilesGlowing(session)).toEqual([])
            expect(session.turnPanel?.fact).toBe('Improving a farm to a town needs an iron.')
        }
    )

    it('the tab stands clear of every chip, lit space and piece', async () => {
        const { session, host: table } = await open('improve-short-some')
        pickCard(session, 'improve')
        for (const target of litSpaces(session)) {
            const label = session.boardOffer.targets.get(target)?.chip?.label ?? ''
            if (label.includes('wood')) {
                continue
            }
            await pressTarget(session, target)
            const placed = [...mapChips(hydrated(table.state), session.boardOffer).values()].flat()
            const [owed, ...more] = placed.filter(({ chip }) => chip.apart)
            expect(more).toEqual([])
            const boxOf = ({ at, chip }: PlacedChip) => boxAround(at, chipLayout(chip))
            const others = [
                ...placed.filter((one) => one !== owed).map(boxOf),
                ...Spaces.filter(({ id }) => litSpaces(session).includes(spaceTarget(id))).map(
                    ({ id }) => squareAround(spaceGeometry(id).centre, SpaceRingFrame)
                )
            ]
            expect(others.filter((box) => overlapOf(boxOf(owed), box) > 0)).toEqual([])
        }
    })
})

describe('R-3.9.3, R-4.3-H3 Tend the Landscape short of its wood', () => {
    it('with one tile it is refused: no tile is both spent and tended', async () => {
        const { session } = await open('tend-short-one-tile')
        pickCard(session, 'improve')
        expect(litSpaces(session)).toEqual([])
        expect(tilesGlowing(session)).toEqual([])
    })

    it('the space rings its own wood red, with no tab more; the tile that pays is not among those to lay', async () => {
        const { session, tiles, sent } = await open('tend-short-three-tiles')
        pickCard(session, 'improve')
        const target = firstLit(session)
        await pressTarget(session, target)
        const { chip, owed } = session.boardOffer.targets.get(target) ?? {}
        expect(chip?.label).toBe('Tend Landscape · 1 wood, short')
        expect(chip?.art).toEqual([{ kind: 'good', good: 'wood', short: true }])
        expect(owed).toBeUndefined()
        expect(session.boardPopup).toBeUndefined()
        expect(tilesGlowing(session)).toEqual(tiles)

        await pressTile(session, tiles[0])
        expect(session.boardOffer.targets.get(target)?.chip?.label).toBe('Tend Landscape · 1 wood')
        expect(session.boardPopup?.choices).toHaveLength(2)
        expect(tilePays(session, tiles[0])?.brings).toBe('wood')
        expect(sent()).toEqual([])
    })

    it('two tiles: one pays, the other is laid, in one Action', async () => {
        const { session, tiles, sent } = await open('tend-short-two-tiles')
        pickCard(session, 'improve')
        const target = firstLit(session)
        await pressTarget(session, target)
        await pressTile(session, tiles[1])
        await pressPopup(session)
        // R-3.9.3 The goods laid may be collected.
        if (sent().length === 0) {
            await pressTarget(session, target)
            await settled(session)
        }
        expect(sent()).toHaveLength(1)
        expect(sent()[0]).toMatchObject({
            type: ActionType.TendLandscape,
            spaceId: spaceIdOf(target),
            tileId: tiles[0],
            wildTiles: [{ tileId: tiles[1], good: 'wood' }]
        })
    })
})

describe('R-3.15.2, R-4.3-H3 Déjà Vu short of its saltpeter', () => {
    async function replaying(name: string, kind: 'explore' | 'improve') {
        const table = await open(name)
        await table.session.playFromHand('repeat')
        flushSync()
        await table.session.replayFromHand(kind)
        flushSync()
        return table
    }

    it('the chip rings its saltpeter; pressed, the tiles glow; pressed again, it takes that back', async () => {
        const { session, tiles, sent } = await replaying('repeat-deja-vu-short', 'explore')
        expect(session.playedControls?.dejaVu).toEqual({
            label: 'Déjà Vu · 1 saltpeter, short',
            short: true
        })
        expect(tilesGlowing(session)).toEqual([])
        await session.payDejaVu()
        flushSync()
        expect(session.playedControls?.dejaVu).toMatchObject({ short: true, asks: true })
        expect(tilesGlowing(session)).toEqual(tiles)
        await session.payDejaVu()
        flushSync()
        expect(session.playedControls?.dejaVu).not.toHaveProperty('asks')
        expect(tilesGlowing(session)).toEqual([])
        expect(sent()).toEqual([])
    })

    it('one tile pays and deals, in one Action', async () => {
        const { session, tiles, sent } = await replaying('repeat-deja-vu-short', 'explore')
        await session.payDejaVu()
        flushSync()
        await pressTile(session, tiles[0])
        expect(sent()).toHaveLength(1)
        expect(sent()[0]).toMatchObject({
            type: ActionType.Explore,
            asRepeat: 'deja-vu',
            wildTiles: [{ tileId: tiles[0], good: 'saltpeter' }]
        })
    })

    it('two tiles pay the saltpeter and then the card’s own good, in that order', async () => {
        const { session, tiles, sent } = await replaying('repeat-deja-vu-short-improve', 'improve')
        await session.payDejaVu()
        flushSync()
        await pressTile(session, tiles[1])
        expect(tilePays(session, tiles[1])?.brings).toBe('saltpeter')
        const target = firstLit(session)
        expect(tilesGlowing(session)).toEqual([])
        await pressTarget(session, target)
        expect(owedAt(session, target)).toBe('1 wood, short')
        expect(tilesGlowing(session)).toEqual([tiles[0]])
        await pressTile(session, tiles[0])
        await pressThrough(session)
        expect(sent()).toHaveLength(1)
        expect(sent()[0]).toMatchObject({
            type: ActionType.Improve,
            asRepeat: 'deja-vu',
            wildTiles: [
                { tileId: tiles[1], good: 'saltpeter' },
                { tileId: tiles[0], good: 'wood' }
            ]
        })
    })

    it('the saltpeter’s tile taken back takes what the card it opened had staged', async () => {
        const { session, tiles, sent } = await replaying('repeat-deja-vu-short-improve', 'improve')
        await session.payDejaVu()
        flushSync()
        await pressTile(session, tiles[1])
        await pressTarget(session, firstLit(session))
        await pressTile(session, tiles[1])
        expect(litSpaces(session)).toEqual([])
        expect(tilesGlowing(session)).toEqual(tiles)
        expect(sent()).toEqual([])
    })

    async function playedAlready(kinds: readonly ActionCardKind[]) {
        const built = await fixtureNamed('repeat-deja-vu-short-improve').build()
        host = built.host
        const { seat } = built
        built.host.edit((state) => {
            const player = state.getPlayerState(seat)
            player.played = kinds.map((kind) => ({ kind, use: 'forfeited' }))
            placeMarker(state, seat, emptySpace(state, 'farm'))
            ruleTown(state, seat)
        })
        const session = await built.host.openSeat(seat)
        await session.playFromHand('repeat')
        flushSync()
        return { session, sent: () => built.host.sent.get(seat) ?? [] }
    }

    /** R-3.5 */
    const Plays: Readonly<
        Record<ActionCardKind, readonly (keyof typeof FeudumRuntime.apiActions)[]>
    > = {
        migrate: [ActionType.Migrate],
        move: [ActionType.Move],
        influence: [ActionType.Influence],
        improve: [ActionType.Improve, ActionType.TendLandscape],
        explore: [ActionType.Explore],
        harvest: [ActionType.Harvest],
        tax: [ActionType.Tax],
        conquer: [ActionType.Conquer, ActionType.StarveThePeople],
        defend: [ActionType.PlayDefend],
        repeat: [],
        guild: [ActionType.GuildAction, ActionType.Feast]
    }

    it.each(ActionCards.map(({ kind, symbols }) => ({ kind, replay: symbols.replay })))(
        'R-3.15 $kind played already: its chip asks for a tile exactly when it has no x2 and may be replayed, and then every Action it sends can carry one',
        async ({ kind, replay }) => {
            const { session, sent } = await playedAlready([kind])
            const byDejaVu = replay === null && kind !== 'repeat'
            const lit = session.bottomHand?.replaying?.lit ?? []
            expect(lit).toEqual(byDejaVu || replay === 'x2' ? [kind] : [])
            if (lit.length === 0) {
                return
            }
            await session.replayFromHand(kind)
            flushSync()
            expect(session.playedControls?.dejaVu).toEqual(
                byDejaVu ? { label: 'Déjà Vu · 1 saltpeter, short', short: true } : undefined
            )
            await session.payDejaVu()
            flushSync()
            expect(tilesGlowing(session).length > 0).toBe(byDejaVu)
            expect(session.turn.cardInput).not.toHaveProperty('wildTiles')
            if (byDejaVu) {
                for (const action of Plays[kind]) {
                    expect(FeudumRuntime.apiActions[action].properties).toHaveProperty('wildTiles')
                }
            }
            expect(sent()).toEqual([])
        }
    )

    it('one tile can’t pay both, so the card is not lit to replay', async () => {
        const { session } = await open('repeat-deja-vu-short-improve-one-tile')
        await session.playFromHand('repeat')
        flushSync()
        expect(session.bottomHand?.replaying?.lit ?? []).not.toContain('improve')
    })
})
