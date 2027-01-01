// @vitest-environment node
import { addPawn, giveMonster, landscapeOn } from '@tabletop/feudum/testing'
import {
    HydratedFeudumGameState,
    Goods,
    placeMarker,
    RegionIds,
    RegionTiles,
    VesselTypes,
    type SpaceId
} from '@tabletop/feudum'
import { render } from 'svelte/server'
import { describe, expect, it } from 'vitest'
import MapLayers from '$lib/components/map/MapLayers.svelte'
import { NoBoardOffer } from '$lib/model/boardOffer.js'
import { pieceKey } from '$lib/model/mapView.js'
import { spaceFaceOf, stackFaceOf } from '$lib/model/placeFaces.js'
import { shownOn } from '$lib/model/shownPieces.js'
import { standingOn } from '$lib/model/spaceGlass.js'
import { fanPlaceOf, glassPlaceOf } from '$lib/model/spacePlace.js'
import { paintOf } from '$lib/testing/fakePaint.js'
import { count } from '$lib/testing/markupReads.js'
import { stateAtCards } from '$lib/testing/sessionSteps.js'
import SpaceGlass from './SpaceGlass.svelte'
import StackFan from './StackFan.svelte'

const Crowded = 'space.forest.2'
const Near = 'space.forest.1'
const Room = {
    page: { x: 0, y: 0, width: 1440, height: 900 },
    view: { x: 330, y: 66, width: 1110, height: 652 }
}

async function crowdedTable(): Promise<HydratedFeudumGameState> {
    const state = await stateAtCards()
    const [ana, bram, cleo] = state.players.map(({ playerId }) => playerId)
    const crowd = (spaceId: SpaceId) => {
        for (const { pawns } of state.players) {
            for (const pawn of pawns) {
                delete pawn.spaceId
                delete pawn.character
            }
        }
        for (const playerId of [ana, bram, cleo]) {
            addPawn(state, playerId, 'monk', spaceId)
            addPawn(state, playerId, 'knight', spaceId)
        }
    }
    crowd(Crowded)
    giveMonster(state, bram, 'behemoth', Crowded)
    const space = state.spaces[Crowded]
    delete space.ruler
    placeMarker(state, ana, Crowded)
    state.spaces[Crowded].serf = { playerId: bram, immune: true }
    landscapeOn(state, Crowded, 'silver-mine', 2)
    return state
}

function glassMarkup(state: HydratedFeudumGameState, spaceId: SpaceId = Crowded): string {
    const face = spaceFaceOf(state, NoBoardOffer, spaceId, (playerId) => playerId)
    return render(SpaceGlass, {
        props: {
            face,
            at: glassPlaceOf(Room, { x: 800, y: 300 }, face.glass.tray),
            state,
            tracks: state,
            offer: NoBoardOffer,
            paintOf,
            colourOf: (playerId: string) => state.getPlayerState(playerId).color
        }
    }).body
}

const mapMarkup = (state: HydratedFeudumGameState) =>
    render(MapLayers, { props: { state, paintOf } }).body

describe('the round glass', () => {
    it('is a picture: its copies are no press, and carry none of the names a flight or a pick looks for', async () => {
        const html = glassMarkup(await crowdedTable())
        for (const hook of [
            'data-world',
            'data-motion',
            'data-space',
            'data-pick',
            'data-open-site',
            'data-enlarge',
            'role="button"',
            'tabindex'
        ]) {
            expect(html).not.toContain(hook)
        }
        expect(html).toMatch(/^(<!--.*?-->)*<div[^>]*aria-hidden="true"/)
        expect(html).toMatch(/^(<!--.*?-->)*<div[^>]* inert/)
    })

    it('R-4.1 draws the space as the map has it, its count left out, for its tray holds what it counts', async () => {
        const state = await crowdedTable()
        const html = glassMarkup(state)
        expect(mapMarkup(state)).toContain('>+3<')
        expect(html).not.toContain('>+3<')
        expect(count(html, 'data-tray-piece=')).toBe(3)
        for (const piece of [`disc:${Crowded}`, `landscape:${Crowded}`, `marker:${Crowded}:serf`]) {
            expect(html).toContain(`data-copied="${piece}"`)
        }
        expect(html).toContain(`data-ruled-ring="${Crowded}"`)
    })

    it.each(['space.sea.2', 'space.forest.2', 'space.mountain.2'] as const)(
        'R-4.1 every kind of thing the map draws on %s is in the glass or in its tray, once',
        async (spaceId) => {
            const state = await crowdedTable()
            const [ana, bram] = state.players.map(({ playerId }) => playerId)
            for (const { pawns } of state.players) {
                for (const pawn of pawns) {
                    pawn.spaceId = spaceId
                    pawn.character ??= 'monk'
                }
            }
            const space = state.spaces[spaceId]
            space.ruler = { playerId: ana, subject: true }
            space.serf = { playerId: bram }
            landscapeOn(state, spaceId, 'silver-mine', 2)
            for (const good of Goods) {
                space.goods[good] = 2
            }
            for (const vessel of VesselTypes) {
                space.vessels[vessel] = 2
            }
            // A field the state gains later is a kind of thing this list, and the glass, must know.
            expect(Object.keys(space).toSorted()).toEqual(
                ['goods', 'landscape', 'location', 'ruler', 'serf', 'vessels'].toSorted()
            )
            const namesIn = (html: string, hook: string) =>
                [...html.matchAll(new RegExp(`${hook}="([^"]+)"`, 'g'))].map(([, name]) => name)
            const map = mapMarkup(state)
            const isHere = (name: string) => name.includes(`:${spaceId}`)
            const pieces = shownOn(state, NoBoardOffer, spaceId)
            const onMap = [
                ...namesIn(map, 'data-world').filter(isHere),
                ...pieces.shown.map(pieceKey)
            ]
            expect(onMap).toEqual(expect.arrayContaining([...pieces.shown.map(pieceKey)]))
            const html = glassMarkup(state, spaceId)
            const drawn = namesIn(html, 'data-copied').filter(
                (name) => isHere(name) || onMap.includes(name)
            )
            const lent = namesIn(html, 'data-tray-piece')
            expect([...drawn, ...lent].toSorted()).toEqual(
                [...onMap, ...pieces.folded.map(pieceKey)].toSorted()
            )
            const known = standingOn(state, NoBoardOffer, spaceId).map(({ key }) => key)
            expect(drawn.filter((name) => !name.startsWith('disc:'))).toEqual(
                expect.arrayContaining(known.filter((key) => !lent.includes(key)))
            )
            expect(known.toSorted()).toEqual(
                onMap.filter((name) => !name.startsWith('disc:')).toSorted()
            )
        }
    )

    it('draws no tray where every piece has its place', async () => {
        const html = glassMarkup(await crowdedTable(), Near)
        expect(html).not.toContain('data-tray')
    })

    it('R-3.14.2 a seal in it is the crowned disc its other side is on the table', async () => {
        const state = await crowdedTable()
        const html = glassMarkup(state)
        expect(count(html, 'data-immune')).toBe(1)
        for (const part of html.split('data-immune').slice(1)) {
            expect(part.slice(0, 600)).not.toMatch(/bead|worth/)
        }
    })

    it('gives a landscape a pale edge, which the map does not', async () => {
        const state = await crowdedTable()
        expect(count(glassMarkup(state), 'data-pale-edge')).toBe(1)
        expect(mapMarkup(state)).not.toContain('data-pale-edge')
    })
})

describe('a stack’s fan', () => {
    it('docs/hidden-information.md: holds epochs alone: no landscape and no tile id', async () => {
        const state = await stateAtCards()
        for (const region of RegionIds) {
            const face = stackFaceOf(state, region)
            const at = fanPlaceOf(Room, { x: 800, y: 700, width: 56 }, face.epochs)
            const html = render(StackFan, { props: { face, at } }).body
            expect(count(html, 'data-fan-tile=')).toBe(state.regionStacks[region].length)
            for (const { id } of RegionTiles) {
                expect(html).not.toContain(id)
            }
            for (const landscape of new Set(Object.values(state.tileLandscapes))) {
                expect(html).not.toContain(landscape)
            }
            expect(html).not.toMatch(/orchard|mine|archery/)
            expect(html).not.toContain('×')
        }
    })
})
