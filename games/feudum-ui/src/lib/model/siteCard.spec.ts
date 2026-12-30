import { assertExists } from '@tabletop/common'
import { addPawn, giveMonster } from '@tabletop/feudum/testing'
import { SvelteMap } from 'svelte/reactivity'
import { describe, expect, it } from 'vitest'
import {
    Goods,
    HydratedFeudumGameState,
    MonsterIds,
    RegionIds,
    RegionTiles,
    Spaces,
    VesselTypes,
    type SpaceId,
    type TileEpoch
} from '@tabletop/feudum'
import { FeudumHost } from '$lib/testing/sessionHarness.js'
import { NoBoardOffer } from './boardOffer.js'
import { spaceFaceOf, stackFaceOf } from './placeFaces.js'
import { readNameOf } from './readName.js'
import { siteCardOf, siteWordsOf } from './siteCard.js'
import { TableLayers, type EnlargedFace } from './tableLayers.svelte.js'

const Names: Readonly<Record<string, string>> = { p1: 'Ana', p2: 'Bram', p3: 'Cleo' }
const nameOf = (playerId: string) => Names[playerId] ?? playerId

function siteWith(edit: (state: HydratedFeudumGameState, spaceId: SpaceId) => void) {
    const host = new FeudumHost(3)
    const spaceId = Spaces[5].id
    host.edit((state) => {
        for (const player of state.players) {
            for (const pawn of player.pawns) {
                if (pawn.spaceId === spaceId) {
                    delete pawn.spaceId
                    delete pawn.character
                }
            }
        }
        for (const monster of MonsterIds) {
            if (state.monsters[monster].spaceId === spaceId) {
                delete state.monsters[monster].spaceId
            }
        }
        const space = state.spaces[spaceId]
        delete space.ruler
        delete space.serf
        delete space.landscape
        for (const good of Goods) {
            space.goods[good] = 0
        }
        for (const vessel of VesselTypes) {
            space.vessels[vessel] = 0
        }
        edit(state, spaceId)
    })
    const state = new HydratedFeudumGameState(structuredClone(host.state))
    return { card: siteCardOf(state, spaceId, nameOf), spaceId, state }
}

describe('the site card (R-4.1)', () => {
    it('lists its markers, its pawns by seat, and its goods by kind with their counts', () => {
        const { card } = siteWith((state, id) => {
            const space = state.spaces[id]
            space.ruler = { playerId: 'p1', subject: true }
            space.serf = { playerId: 'p2', immune: true }
            space.goods.iron = 3
            space.goods.food = 1
            addPawn(state, 'p1', 'knight', id)
            addPawn(state, 'p2', 'farmer', id)
            addPawn(state, 'p1', 'monk', id)
        })
        expect(card.markers.map(({ label, name }) => `${label} ${name}`)).toEqual([
            'Ruler Ana',
            'Subject Ana',
            'Serf Bram'
        ])
        expect(card.markers.map(({ immune }) => immune)).toEqual([false, false, true])
        expect(card.pawns.map(({ name, label }) => `${name} ${label}`)).toEqual([
            'Ana Knight, Monk',
            'Bram Farmer'
        ])
        expect(card.goods).toEqual([
            { good: 'iron', count: 3 },
            { good: 'food', count: 1 }
        ])
    })

    it('an empty site lists only its title', () => {
        const { card } = siteWith(() => {})
        expect(card.markers).toEqual([])
        expect(card.pawns).toEqual([])
        expect(card.goods).toEqual([])
        expect(card.vessels).toEqual([])
    })

    it('is told in words to a screen reader: every row, a seal and whose a monster is among them', () => {
        const { card } = siteWith((state, id) => {
            const space = state.spaces[id]
            space.ruler = { playerId: 'p1', subject: true }
            space.serf = { playerId: 'p2', immune: true }
            space.goods.wood = 2
            space.vessels.ship = 1
            space.vessels.submersible = 2
            addPawn(state, 'p1', 'knight', id)
            addPawn(state, 'p1', 'monk', id)
            addPawn(state, 'p3', 'noble', id)
            giveMonster(state, 'p2', 'behemoth', id)
        })
        expect(siteWordsOf(card)).toBe(
            'Ruler: Ana. Subject: Ana. Serf: Bram, immune. ' +
                'Ana: Knight, Monk. Cleo: Noble. Behemoth: Bram. 2 wood. ' +
                'Abandoned: ship, 2 submersible.'
        )
    })

    it('a space with nothing on it has no words but its place', () => {
        const { card } = siteWith(() => {})
        expect(siteWordsOf(card)).toBe('')
    })

    it('R-4.1 its place is its region, its kind and who rules it, and no number', () => {
        const named = (spaceId: SpaceId, edit: (state: HydratedFeudumGameState) => void) =>
            siteCardOf(siteWith(edit).state, spaceId, nameOf).place
        for (const { id } of Spaces) {
            const place = named(id, () => {})
            expect(place).toMatch(
                /^(Sea|Island|Forest|Desert|Badlands|Mountain) (outpost|farm|town|(farmer|merchant|alchemist|knight|noble|monk) feudum)(, ruled by Ana|, ruled by Bram|, ruled by Cleo)?$/
            )
            const ruled = named(id, (state) => {
                state.spaces[id].ruler = { playerId: 'p2', subject: false }
            })
            expect(ruled).toMatch(/, ruled by Bram$/)
        }
    })
})

describe('a space under the glass', () => {
    const Forest1 = 'space.forest.1'
    const face = (spaceId: SpaceId): EnlargedFace => {
        const { state } = siteWith(() => {})
        return spaceFaceOf(state, NoBoardOffer, spaceId, nameOf)
    }

    it('is read alone, named for its place, and any press or Escape puts it back', () => {
        const layers = new TableLayers()
        layers.readPlace(() => face(Forest1))
        expect(layers.read).toMatchObject({ at: 0, of: 1, face: { spaceId: Forest1 } })
        expect(readNameOf(face(Forest1))).toMatch(/^Forest [a-z ]+$/)
        layers.step(1)
        expect(layers.enlarged).toMatchObject({ kind: 'space', spaceId: Forest1 })
        expect(layers.escape()).toBe(true)
        expect(layers.read).toBeUndefined()
        expect(layers.escape()).toBe(false)
    })

    it('R-5.1 is gone as another seat looks on', () => {
        const seat = new SvelteMap([['viewer', 'p1']])
        const layers = new TableLayers(undefined, () => seat.get('viewer'))
        layers.readPlace(() => face(Forest1))
        seat.set('viewer', 'p2')
        expect(layers.read).toBeUndefined()
    })
})

describe('a stack read (R-4.3.1)', () => {
    const [region] = RegionIds
    const showing = (edit: (state: HydratedFeudumGameState) => void) => siteWith(edit).state
    const stacked = (epochs: readonly TileEpoch[]) =>
        showing((state) => {
            // A region's four tiles are one of each epoch, so two of one epoch lie in no real
            // stack.
            state.regionStacks[region] = epochs.map((epoch) => tileOf(epoch))
        })
    const tileOf = (epoch: TileEpoch) => {
        const tile = RegionTiles.find((one) => one.region === region && one.epoch === epoch)
        assertExists(tile, 'R-4.3.1 Each region has a tile of every epoch')
        return tile.id
    }
    const nameFor = (epochs: readonly TileEpoch[]) =>
        readNameOf(stackFaceOf(stacked(epochs), region))

    it('is named with how many tiles of each epoch it holds, lowest first', () => {
        expect(nameFor([4])).toBe(`The ${region} stack: 1 of epoch 4`)
        expect(nameFor([2, 2, 2])).toBe(`The ${region} stack: 3 of epoch 2`)
        expect(nameFor([3, 1, 3])).toBe(`The ${region} stack: 1 of epoch 1, 2 of epoch 3`)
        expect(nameFor([4, 2, 3, 2])).toBe(
            `The ${region} stack: 2 of epoch 2, 1 of epoch 3, 1 of epoch 4`
        )
    })

    it('docs/hidden-information.md: tells no landscape and no tile of its own', () => {
        const state = stacked([1, 2, 4])
        const told = JSON.stringify(stackFaceOf(state, region)) + nameFor([1, 2, 4])
        for (const { id } of RegionTiles) {
            expect(told).not.toContain(id)
        }
        for (const landscape of new Set(Object.values(state.tileLandscapes))) {
            expect(told).not.toContain(landscape)
        }
    })

    it('is gone as its last tile goes', () => {
        const table = new SvelteMap([['state', stacked([4])]])
        const layers = new TableLayers()
        layers.readPlace(() => {
            const state = table.get('state')
            assertExists(state, 'The table has a state')
            return stackFaceOf(state, region)
        })
        expect(layers.read).toBeDefined()
        table.set('state', stacked([]))
        expect(layers.read).toBeUndefined()
        layers.closeEnlarged()
        expect(layers.goesHome).toBeUndefined()
    })
})
