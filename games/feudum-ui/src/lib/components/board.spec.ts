// @vitest-environment node
import { render } from 'svelte/server'
import { describe, expect, it, vi } from 'vitest'
import { assertExists, type Color } from '@tabletop/common'
import { HydratedFeudumGameState, knightRows, type SpaceId } from '@tabletop/feudum'
import { PlainChrome, type BoardChrome } from '$lib/model/boardChrome.js'
import { markerTarget, spaceTarget, type BoardOffer } from '$lib/model/boardOffer.js'
import { colourPaint, seatPaint } from '$lib/model/seatPaint.js'
import { atPlayingCards } from '$lib/testing/turnTable.js'
import { GuildAreaWidth, GuildAreas, MapArea, TableArea } from '$lib/utils/boardGeometry.js'
import { gonePlace } from '$lib/utils/stepMarkShapes.js'
import { AssetIds } from '$lib/art/assetMap.js'
import { everyAssetSupplied } from '$lib/testing/fakeArt.js'
import { InPlace } from '$lib/model/guildSlide.js'
import { stepBox } from '$lib/model/stepFrame.js'
import type { ShownMarks } from '$lib/model/shownMarks.js'
import { count } from '$lib/testing/markupReads.js'
import Board from './Board.svelte'

const session = vi.hoisted(() => {
    const current: Record<string, unknown> = {}
    return { current }
})
vi.mock('$lib/model/sessionContext.svelte.js', () => ({
    getGameSession: () => session.current
}))

const folder = vi.hoisted(() => {
    const files: Record<string, string> = {}
    return { files }
})
vi.mock('$lib/art/suppliedFiles.js', () => ({
    get suppliedFiles() {
        return folder.files
    }
}))

async function boardOf(boardChrome?: BoardChrome, serfOn?: SpaceId, shown?: ShownMarks) {
    const { host } = await atPlayingCards(['explore'])
    const gameState = new HydratedFeudumGameState(structuredClone(host.state))
    if (serfOn) {
        gameState.spaces[serfOn].serf = { playerId: gameState.players[1].playerId }
    }
    const colors = {
        getPlayerUiColor: () => '#102030',
        getUiColor: () => '#405060'
    }
    session.current = {
        gameState,
        shownState: gameState,
        boardAnimator: { tokens: [], attach: () => {} },
        guildSlider: { drawn: InPlace },
        stepRings: { shown: [] },
        stepMarking: { shown },
        chipSizes: { told: { pixel: 1.5 } },
        boardAsk: {},
        boardChrome,
        myPlayerId: gameState.players[0].playerId,
        getPlayerName: (playerId: string) => playerId,
        colors,
        paintOf: (playerId: string) => seatPaint(colors, playerId, playerId),
        colourPaintOf: (colour: Color) => colourPaint(colors, colour),
        colourOf: (playerId: string) => gameState.getPlayerState(playerId).color
    }
    return { gameState, html: render(Board).body }
}

describe('Contract, The table: the guild boards down each side of the map, as printed (R-1.2.3)', () => {
    it('draws the six boards as printed: West Alchemist, Merchant, Farmer from the top; East Knight, Noble, Monk', async () => {
        const { html } = await boardOf()
        const boards = [...html.matchAll(/<rect[^>]*data-guild-board="([a-z]+)"[^>]*>/g)].map(
            ([tag, guild]) => ({
                guild,
                x: Number(tag.match(/ x="([\d.]+)"/)?.[1]),
                y: Number(tag.match(/ y="([\d.]+)"/)?.[1])
            })
        )
        expect(boards).toHaveLength(6)
        const down = (west: boolean) =>
            boards
                .filter(({ x }) => x < MapArea.x === west)
                .toSorted((a, b) => a.y - b.y)
                .map(({ guild }) => guild)
        expect(down(true)).toEqual(['alchemist', 'merchant', 'farmer'])
        expect(down(false)).toEqual(['knight', 'noble', 'monk'])
        for (const guild of ['alchemist', 'merchant', 'farmer'] as const) {
            expect(GuildAreas[guild].x + GuildAreaWidth).toBeLessThanOrEqual(MapArea.x)
        }
        for (const guild of ['knight', 'noble', 'monk'] as const) {
            expect(GuildAreas[guild].x).toBeGreaterThanOrEqual(MapArea.x + MapArea.width)
        }
    })

    it('draws no standings strip, no rail and no score ring', async () => {
        const { html } = await boardOf()
        expect(html).not.toContain('data-guild-strip')
        expect(html).not.toContain('data-guild-rail')
        expect(html).not.toContain('data-score-ring')
        expect(html).not.toContain('data-score-space')
    })
})

describe('Readiness gate on images: the board ships no file it does not draw', () => {
    it('R-1.1 the board draws every board file the folder supplies', async () => {
        Object.assign(folder.files, everyAssetSupplied())
        try {
            const { html } = await boardOf()
            const boardFiles = AssetIds.filter((id) => id.startsWith('board.'))
            expect(boardFiles.length).toBeGreaterThan(0)
            for (const id of boardFiles) {
                expect(html, id).toContain(`href="/art/${id}.webp"`)
            }
        } finally {
            for (const key of Object.keys(folder.files)) {
                Reflect.deleteProperty(folder.files, key)
            }
        }
    })
})

describe("Board stands the layers in the contract's order (R-1.2, S72)", () => {
    it('R-1.2 draws the map and the tracks, then the chips, the fight and the guild areas, with no supply strip under them', async () => {
        const { html } = await boardOf()
        const order = [
            'ground',
            'routes',
            'locations',
            'contents',
            'pieces',
            'tracks',
            'step-marks',
            'chips',
            'fight',
            'guilds',
            'motion'
        ]
        const places = order.map((layer) => html.indexOf(`data-layer="${layer}"`))
        expect(places.every((place) => place > -1)).toBe(true)
        expect(places).toEqual([...places].sort((a, b) => a - b))
    })

    it('Contract, The step shown: draws one ring a space, an arrow a step, and three of what left with a count for the rest, none a press', async () => {
        const pawn = { kind: 'pawn', playerId: 'p2', character: 'monk' } as const
        const gone = [
            { kind: 'monster', playerId: 'p2', monster: 'behemoth' },
            pawn,
            pawn,
            pawn,
            { kind: 'marker', playerId: 'p2' }
        ] as const
        const spaceId = 'space.desert.2'
        const bare = { kept: [], spared: [] }
        const { html } = await boardOf(undefined, undefined, {
            key: 'step',
            seat: 'p1',
            spaces: [
                { spaceId: 'space.desert.1', seat: 'p1', gone: [] },
                { spaceId, seat: 'p1', gone }
            ],
            arrows: [{ from: 'space.desert.1', to: spaceId }],
            left: [
                {
                    spaceId,
                    gone,
                    place: gonePlace(spaceId, gone.length, bare, stepBox(spaceId), 1.5)
                }
            ]
        })
        const marks = html.slice(
            html.indexOf('data-layer="step-marks"'),
            html.indexOf('data-layer="chips"')
        )
        expect(count(marks, 'data-step-mark=')).toBe(2)
        expect(count(marks, 'data-step-arrow')).toBe(1)
        expect([...marks.matchAll(/data-gone="([a-z]+)"/g)].map(([, kind]) => kind)).toEqual([
            'monster',
            'pawn',
            'pawn'
        ])
        expect(marks).toContain('count +2')
        expect(marks).not.toMatch(/role="button"|tabindex/)
    })

    it("R-1.2 draws a space's chip, a marker's tab and a previewed marker's red cross over the stacks and the die", async () => {
        const chip = { kind: 'cost', label: '1 food', tone: 'rose' } as const
        const offer: BoardOffer = {
            targets: new Map([
                [spaceTarget('space.desert.2'), { role: 'lit', chip, declines: true }],
                [markerTarget('space.desert.2', 'p2', 'serf'), { role: 'lit', chip }]
            ]),
            dimsRest: true,
            previews: [
                {
                    spaceId: 'space.desert.3',
                    role: 'serf',
                    target: spaceTarget('space.desert.3'),
                    playerId: 'p1',
                    declines: true
                }
            ]
        }
        const { html } = await boardOf(
            { ...PlainChrome, press: vi.fn(), decline: vi.fn(), offer },
            'space.desert.2'
        )
        const placesOf = (drawn: RegExp) => [...html.matchAll(drawn)].map(({ index }) => index)
        const chips = placesOf(/data-chip="rose"|data-decline="/g)
        const lying = placesOf(/data-stack="|aria-label="progress die"/g)
        expect(chips).toHaveLength(4)
        expect(lying).toHaveLength(7)
        expect(Math.min(...chips)).toBeGreaterThan(Math.max(...lying))
    })

    it("R-3.14.2 gives a still marker's tab no press, and a lit marker's one", async () => {
        const serf = markerTarget('space.desert.2', 'p2', 'serf')
        const chip = { kind: 'cost', label: '1 food', tone: 'rose' } as const
        const pressesOn = async (look: { readonly still?: true }) => {
            const offer: BoardOffer = {
                targets: new Map([[serf, { role: 'lit', chip, declines: true, ...look }]]),
                dimsRest: true
            }
            const chrome = { ...PlainChrome, press: vi.fn(), decline: vi.fn(), offer }
            const { html } = await boardOf(chrome, 'space.desert.2')
            expect(html).toContain('data-chip="rose"')
            return [...html.matchAll(/data-chip-press|data-decline="/g)].length
        }
        expect(await pressesOn({})).toBe(2)
        expect(await pressesOn({ still: true })).toBe(0)
    })

    it('R-4.12 draws the epoch marker with the sky, under every tab and the fight', async () => {
        const { html } = await boardOf()
        const marker = html.indexOf('data-epoch-marker')
        expect(marker).toBeGreaterThan(html.indexOf('data-layer="locations"'))
        expect(marker).toBeLessThan(html.indexOf('data-layer="contents"'))
    })

    it('R-1.4-H1 paints a seat and a colour no seat plays from the colourizer alone', async () => {
        const { html, gameState } = await boardOf()
        expect(html).toContain('#102030')
        const dummy = knightRows(gameState).some(({ row }) => 'dummy' in row.owner)
        expect(html.includes('#405060')).toBe(dummy)
    })

    it('Contract, The general supply: the board is the table, with no strip under it', async () => {
        const { html } = await boardOf()
        expect(html).not.toContain('data-layer="margin"')
        expect(html).not.toContain('data-margin')
        const surface = html.match(/<svg[^>]*data-board-surface[^>]*>/)?.[0]
        assertExists(surface, 'The board draws its surface')
        const { x, y, width, height } = TableArea
        expect(surface).toContain(`width="${width}"`)
        expect(surface).toContain(`height="${height}"`)
        expect(surface).toContain(`viewBox="${x} ${y} ${width} ${height}"`)
    })

    it('Contract, The table: the map stands in its own box between the boards', async () => {
        const { html } = await boardOf()
        const box = html.match(/<rect[^>]*data-map-box[^>]*>/)?.[0]
        assertExists(box, 'The table marks the map')
        const { x, y, width, height } = MapArea
        expect(box).toContain(`x="${x}"`)
        expect(box).toContain(`y="${y}"`)
        expect(box).toContain(`width="${width}"`)
        expect(box).toContain(`height="${height}"`)
    })
})
