// @vitest-environment node
import { abandonVessel, addPawn, giveMonster, landscapeOn } from '@tabletop/feudum/testing'
import {
    Goods,
    HydratedFeudumGameState,
    MonsterIds,
    placeMarker,
    Spaces,
    VesselTypes,
    type SpaceId
} from '@tabletop/feudum'
import { describe, expect, it } from 'vitest'
import { FeudumHost } from '$lib/testing/sessionHarness.js'
import { MapArea, plateBox, spaceGeometry } from '$lib/utils/boardGeometry.js'
import { NoBoardOffer, pawnTarget, type BoardOffer } from './boardOffer.js'
import { pieceKey } from './mapView.js'
import { GlassAcross, spaceGlassOf, standingOn, trayKey } from './spaceGlass.js'

const Everywhere = Spaces.map(({ id }) => id)
const Inner = 'space.forest.2'

function bare(state: HydratedFeudumGameState, spaceId: SpaceId) {
    for (const { pawns } of state.players) {
        for (const pawn of pawns) {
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
    for (const vessel of VesselTypes) {
        space.vessels[vessel] = 0
    }
    for (const good of Goods) {
        space.goods[good] = 0
    }
}

function tableWith(
    spaceId: SpaceId,
    edit: (state: HydratedFeudumGameState) => void
): HydratedFeudumGameState {
    const host = new FeudumHost(4)
    host.edit((state) => {
        bare(state, spaceId)
        edit(state)
    })
    return new HydratedFeudumGameState(structuredClone(host.state))
}

function inPlace(state: HydratedFeudumGameState, spaceId: SpaceId) {
    placeMarker(state, 'p1', spaceId)
    placeMarker(state, 'p2', spaceId)
    landscapeOn(state, spaceId, 'silver-mine', 3)
    state.spaces[spaceId].goods.iron = 2
    addPawn(state, 'p1', 'farmer', spaceId)
    addPawn(state, 'p1', 'knight', spaceId)
    addPawn(state, 'p2', 'monk', spaceId)
    addPawn(state, 'p3', 'noble', spaceId)
}

const glassOf = (state: HydratedFeudumGameState, spaceId: SpaceId, offer = NoBoardOffer) =>
    spaceGlassOf(state, offer, spaceId)

const reachOf = (
    { parts }: ReturnType<typeof standingOn>[number],
    middle: { readonly x: number; readonly y: number }
) =>
    Math.max(
        ...parts.map(({ x, y, width, height, corner }) => {
            const across = Math.max(middle.x - x, x + width - middle.x) - corner
            const down = Math.max(middle.y - y, y + height - middle.y) - corner
            return Math.hypot(Math.max(0, across), Math.max(0, down)) + corner
        })
    )

const middleOf = ({ view }: ReturnType<typeof spaceGlassOf>) => ({
    x: view.x + view.width / 2,
    y: view.y + view.height / 2
})

describe('the round glass over a space', () => {
    it('is 224 board units across, its space in the middle but at the map’s edge', () => {
        for (const spaceId of Everywhere) {
            const glass = glassOf(
                tableWith(spaceId, () => {}),
                spaceId
            )
            expect(glass.view).toMatchObject({ width: GlassAcross, height: GlassAcross })
            const { centre } = spaceGeometry(spaceId)
            const inland =
                Math.min(centre.x - MapArea.x, MapArea.x + MapArea.width - centre.x) >=
                GlassAcross / 2
            expect(middleOf(glass).y).toBe(centre.y)
            if (inland) {
                expect(middleOf(glass)).toEqual(centre)
            } else {
                expect(middleOf(glass).x).not.toBe(centre.x)
            }
        }
    })

    it('shows no more than the map where nothing on the space needs the room', () => {
        for (const spaceId of Everywhere) {
            const { view } = glassOf(
                tableWith(spaceId, () => {}),
                spaceId
            )
            expect(view.x).toBeGreaterThanOrEqual(MapArea.x)
            expect(view.x + view.width).toBeLessThanOrEqual(MapArea.x + MapArea.width)
        }
    })

    it('R-4.1 every space’s four places, its markers and its goods stand whole in it, with no tray', () => {
        for (const spaceId of Everywhere) {
            const state = tableWith(spaceId, (table) => inPlace(table, spaceId))
            const glass = glassOf(state, spaceId)
            expect([spaceId, glass.tray]).toEqual([spaceId, []])
            const middle = middleOf(glass)
            for (const one of standingOn(state, NoBoardOffer, spaceId)) {
                expect(reachOf(one, middle), `${one.key} at ${spaceId}`).toBeLessThan(
                    GlassAcross / 2
                )
            }
        }
    })

    it('R-4.1 whatever stands on a space is in the glass or in its tray, and in one of them alone', () => {
        for (const spaceId of Everywhere) {
            const state = tableWith(spaceId, (table) => {
                inPlace(table, spaceId)
                addPawn(table, 'p4', 'alchemist', spaceId)
                giveMonster(table, 'p4', 'behemoth', spaceId)
                for (const vessel of VesselTypes) {
                    abandonVessel(table, spaceId, vessel)
                }
                for (const good of Goods) {
                    table.spaces[spaceId].goods[good] = 1
                }
            })
            const glass = glassOf(state, spaceId)
            const middle = middleOf(glass)
            const tray = glass.tray.map((piece) => trayKey(piece, spaceId))
            expect(new Set(tray).size).toBe(tray.length)
            const whole = standingOn(state, NoBoardOffer, spaceId).filter(
                (one) => !tray.includes(one.key) && reachOf(one, middle) < GlassAcross / 2
            )
            const lent = standingOn(state, NoBoardOffer, spaceId).filter(({ key }) =>
                tray.includes(key)
            )
            const folded = tray.length - lent.length
            expect(whole.length + lent.length).toBe(standingOn(state, NoBoardOffer, spaceId).length)
            expect(folded).toBe(2)
        }
    })

    it.each([
        [
            'three kinds of goods and a flying machine left there',
            Goods.slice(0, 3),
            ['flying-machine']
        ],
        ['a vessel of each kind left there', [], VesselTypes]
    ] as const)(
        'by the map’s edge, full, with %s, what the tray can’t hold stays whole in the glass',
        (_what, goods, vessels) => {
            for (const spaceId of [
                'space.sea.2',
                'space.mountain.1',
                'space.mountain.2'
            ] as const) {
                const state = tableWith(spaceId, (table) => {
                    inPlace(table, spaceId)
                    table.spaces[spaceId].goods.iron = 0
                    for (const good of goods) {
                        table.spaces[spaceId].goods[good] = 1
                    }
                    for (const vessel of vessels) {
                        abandonVessel(table, spaceId, vessel)
                    }
                })
                const middle = middleOf(glassOf(state, spaceId))
                for (const one of standingOn(state, NoBoardOffer, spaceId)) {
                    if (!one.lent) {
                        expect(reachOf(one, middle), `${one.key} at ${spaceId}`).toBeLessThan(
                            GlassAcross / 2
                        )
                    }
                }
            }
        }
    )

    it('R-1.1 a plate of goods is whole in the round, or its last kinds are in the tray', () => {
        const state = tableWith(Inner, (table) => {
            table.spaces[Inner].goods.iron = 1
            table.spaces[Inner].goods.food = 1
        })
        const kinds = 2 - glassOf(state, Inner).tray.length
        const { x, y, width, height } = plateBox(spaceGeometry(Inner).plate, kinds)
        const { centre } = spaceGeometry(Inner)
        const corner = 8
        const reach = Math.hypot(x + width - corner - centre.x, y + height - corner - centre.y)
        expect(reach + corner).toBeLessThan(GlassAcross / 2)
    })

    it('its tray holds the pieces the map folds into its count, in the order they lie', () => {
        const state = tableWith(Inner, (table) => {
            inPlace(table, Inner)
            addPawn(table, 'p3', 'monk', Inner)
            addPawn(table, 'p4', 'alchemist', Inner)
            giveMonster(table, 'p2', 'behemoth', Inner)
        })
        expect(
            glassOf(state, Inner).tray.map((piece) =>
                piece.kind === 'pawn' ? `${piece.playerId} ${piece.character}` : piece.kind
            )
        ).toEqual(['p3 monk', 'p4 alchemist', 'monster'])
        expect(glassOf(state, Inner).tray.at(-1)).toMatchObject({ playerId: 'p2' })
    })

    it('R-4.1 a pick that brings a folded piece out on the map brings it out in the glass', () => {
        const state = tableWith(Inner, (table) => {
            inPlace(table, Inner)
            addPawn(table, 'p4', 'alchemist', Inner)
        })
        const [folded] = glassOf(state, Inner).tray
        expect(folded).toMatchObject({ playerId: 'p4' })
        const pawn = state.getPlayerState('p4').pawns.find(({ spaceId }) => spaceId === Inner)
        const offer: BoardOffer = {
            ...NoBoardOffer,
            targets: new Map([[pawnTarget('p4', pawn?.n ?? 1), { role: 'lit' as const }]])
        }
        const [other] = glassOf(state, Inner, offer).tray
        expect(other).toMatchObject({ playerId: 'p3' })
        expect(standingOn(state, offer, Inner)[0].key).toBe(
            pieceKey({
                kind: 'pawn',
                playerId: 'p4',
                n: pawn?.n ?? 1,
                character: 'alchemist',
                drunk: false
            })
        )
    })

    it('draws the spaces near it and leaves the far ones out', () => {
        const glass = glassOf(
            tableWith(Inner, () => {}),
            Inner
        )
        const spaces = glass.spaces.map(({ id }) => id)
        expect(spaces).toContain(Inner)
        expect(spaces).toContain('space.sea.3')
        expect(spaces).not.toContain('space.mountain.2')
        expect(spaces).not.toContain('space.island.4')
    })
})
