// @vitest-environment node
import { render } from 'svelte/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
    EpicVoyageTrack,
    EpochTrack,
    HydratedFeudumGameState,
    MilitaryServiceTrack,
    RegionIds,
    RegionTiles,
    RegionTileChart
} from '@tabletop/feudum'
import { everyAssetSupplied } from '$lib/testing/fakeArt.js'
import { DieSize, TableArea, barrelCentre } from '$lib/utils/boardGeometry.js'
import EpochSky from './EpochSky.svelte'
import TrackGround from './TrackGround.svelte'
import TrackLayers from './TrackLayers.svelte'
import { PlainChrome, type BoardChrome } from '$lib/model/boardChrome.js'
import { militaryTarget, stackTarget, voyageTarget } from '$lib/model/boardOffer.js'
import { mapVeil } from '$lib/model/mapVeil.js'
import { rectD } from '$lib/utils/veilShapes.js'
import { stateAtCards } from '$lib/testing/sessionSteps.js'
import { count, pieceMarkup } from '$lib/testing/markupReads.js'
import { paintOf } from '$lib/testing/fakePaint.js'

const folder = vi.hoisted(() => {
    const files: Record<string, string> = {}
    return { files }
})
vi.mock('$lib/art/suppliedFiles.js', () => ({
    get suppliedFiles() {
        return folder.files
    }
}))

const tracks = (state: HydratedFeudumGameState, chrome?: BoardChrome) => {
    const props = {
        state,
        paintOf,
        colourOf: (playerId: string) => state.getPlayerState(playerId).color
    }
    return [
        render(TrackGround, { props }).body,
        render(EpochSky, { props: { state, ...(chrome ? { chrome } : {}) } }).body,
        render(TrackLayers, { props: { ...props, ...(chrome ? { chrome } : {}) } }).body
    ].join('')
}

function emptyTheFolder() {
    for (const key of Object.keys(folder.files)) {
        delete folder.files[key]
    }
}

beforeEach(emptyTheFolder)

describe('the score track (R-1.2.5, R-6)', () => {
    it('R-6 the table draws no score ring or disc: each score reads in its seat', async () => {
        const state = await stateAtCards()
        const html = tracks(state)
        expect(count(html, 'data-score-space=')).toBe(0)
        expect(count(html, 'data-score-ring')).toBe(0)
        for (const { playerId } of state.players) {
            expect(html).not.toContain(`data-world="score:${playerId}"`)
        }
    })
})

describe('what the print already holds (R-4.3, R-4.10, R-4.11)', () => {
    it('R-4.11, R-4.3.2, R-4.10.2 draws its own plain version with no map file', async () => {
        const state = await stateAtCards()
        state.regionStacks[RegionIds[0]] = []
        const html = tracks(state)
        expect(html).toContain('data-drawn-sky')
        expect(html).toContain('data-drawn-chart')
        expect(html).toContain('data-drawn-tracks')
        expect(html).toContain('data-drawn-barrel')
        expect(html).toContain('data-printed-v')
        expect(count(html, 'data-chart-row=')).toBe(RegionTileChart.length)
        expect(count(html, 'data-ray=')).toBe(EpochTrack.length)
        expect(html).toContain('data-writ-icon=')
    })

    it('R-4.11, R-4.3.2, R-4.10.2 draws no second copy over the map file', async () => {
        Object.assign(folder.files, everyAssetSupplied())
        const state = await stateAtCards()
        state.regionStacks[RegionIds[0]] = []
        const html = tracks(state)
        expect(html).not.toContain('data-drawn-sky')
        expect(html).not.toContain('data-drawn-chart')
        expect(html).not.toContain('data-drawn-tracks')
        expect(html).not.toContain('data-drawn-barrel')
        expect(html).not.toContain('data-printed-v')
    })

    it('R-4.11, R-4.10.2 draws what state changes either way', async () => {
        for (const art of [false, true]) {
            emptyTheFolder()
            if (art) {
                Object.assign(folder.files, everyAssetSupplied())
            }
            const state = await stateAtCards()
            const [a, b] = state.players
            a.barrel = 2
            state.voyageTrack = { [b.playerId]: 'track.voyage.2' }
            state.militaryService = { [a.playerId]: 'track.military.1' }
            state.epoch = EpochTrack[2].id
            const html = tracks(state)
            expect(html).toContain(`data-epoch-marker="${EpochTrack[2].ray}"`)
            expect(html).toContain(`data-barrel="${a.playerId}" data-sulfur="2"`)
            expect(html).toContain(`data-world="barrel:${a.playerId}:1"`)
            expect(html).not.toContain(`data-world="barrel:${a.playerId}:2"`)
            expect(pieceMarkup(html, `voyage:${b.playerId}`)).toContain(`seat-${b.playerId}`)
            expect(html).toContain(`data-world="service:${a.playerId}:1"`)
            expect(html).toContain('data-world="progress-die"')
        }
    })

    it("R-4.10.2 places a seat's barrel by its colour", async () => {
        const state = await stateAtCards()
        const [a] = state.players
        a.barrel = 1
        const { x, y } = barrelCentre(a.color)
        expect(tracks(state)).toContain(`x="${x - 27}" y="${y - 27}"`)
    })

    it('R-4.11.1 draws the progress die as a die: a wooden face of pips, no word, its name and size kept', async () => {
        for (const files of [{}, everyAssetSupplied()]) {
            emptyTheFolder()
            Object.assign(folder.files, files)
            const die = pieceMarkup(tracks(await stateAtCards()), 'progress-die')
            expect(die).toContain('data-motion="progress-die"')
            expect(die).toContain('role="img" aria-label="progress die" data-die')
            expect(die).toContain('<title>Progress die</title>')
            expect(die).toContain(`width="${DieSize}" height="${DieSize}"`)
            expect(die).not.toMatch(/>\s*die\s*</)
            expect(count(die, 'data-die-pip')).toBe(5)
        }
    })

    it("R-4.3.1 shows each stack's top epoch and count, and the V only under an empty one", async () => {
        const state = await stateAtCards()
        const [region, emptied] = RegionIds
        const fourth = RegionTiles.filter(({ epoch }) => epoch === 4).map(({ id }) => id)
        state.regionStacks[region] = fourth.slice(0, 2)
        state.regionStacks[emptied] = []
        const html = tracks(state)
        expect(html).toContain(`data-stack="${region}" data-count="2"`)
        expect(html).toContain(`data-stack="${emptied}" data-count="0"`)
        expect(html).not.toContain(`data-world="stack:${emptied}"`)
        expect(count(html, 'data-printed-v')).toBe(1)
        expect(pieceMarkup(html, `stack:${region}`)).toContain('>2<')
    })

    it("R-3.7.5 draws the track's spaces from the data with no map file", async () => {
        const html = tracks(await stateAtCards())
        expect(count(html, 'data-writ-icon=')).toBe(
            EpicVoyageTrack.filter(({ writDraw }) => writDraw).length
        )
        for (const { penalty } of MilitaryServiceTrack) {
            expect(html).toContain(`>${penalty}<`)
        }
    })
})

describe('Contract, Dimming: the tracks under a map pick', () => {
    const picking = (targets: BoardChrome['offer']['targets']): BoardChrome => ({
        ...PlainChrome,
        offer: { targets, dimsRest: true }
    })

    it('each piece on a track lies under its own veil but a lit one, none drawn see-through', async () => {
        const state = await stateAtCards()
        const [a, b] = state.players
        a.barrel = 1
        state.voyageTrack = { [b.playerId]: 'track.voyage.2' }
        state.militaryService = { [a.playerId]: 'track.military.1' }
        const [lit, unlit] = RegionIds
        const chrome = picking(
            new Map([
                [stackTarget(lit), { role: 'lit' }],
                [voyageTarget(2), { role: 'lit' }]
            ])
        )
        const html = tracks(state, chrome)
        expect(html).not.toMatch(/\sopacity="/)
        const veiled = (piece: string) => pieceMarkup(html, piece).includes('data-dim-veil="piece"')
        expect(veiled(`stack:${lit}`)).toBe(false)
        expect(veiled(`stack:${unlit}`)).toBe(true)
        expect(veiled(`voyage:${b.playerId}`)).toBe(false)
        expect(veiled(`service:${a.playerId}:1`)).toBe(true)
        expect(veiled(`barrel:${a.playerId}:0`)).toBe(true)
        expect(veiled('progress-die')).toBe(true)
        expect(veiled('epoch-marker')).toBe(true)
        expect(tracks(state)).not.toContain('data-dim-veil')
    })

    it('the map’s veil has a hole at each place on the print that stays lit, and at no other', () => {
        const none = mapVeil({ targets: new Map(), dimsRest: true })
        const holes = (target: ReturnType<typeof stackTarget>) =>
            mapVeil({ targets: new Map([[target, { role: 'lit' }]]), dimsRest: true })
        expect(none.match(/M/g)).toHaveLength(1)
        for (const target of [stackTarget(RegionIds[0]), voyageTarget(3), militaryTarget(1)]) {
            expect(holes(target).startsWith(none)).toBe(true)
            expect(holes(target).match(/M/g)).toHaveLength(2)
        }
        const dimmed = new Map([[voyageTarget(3), { role: 'dimmed' as const }]])
        expect(mapVeil({ targets: dimmed, dimsRest: true })).toBe(none)
    })

    it('the veil covers the whole table drawn, where the guild boards are printed too', () => {
        expect(mapVeil({ targets: new Map(), dimsRest: true })).toBe(rectD(TableArea))
    })
})
