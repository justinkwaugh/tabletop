import { assertExists } from '@tabletop/common'
import { Goods, HydratedFeudumGameState } from '@tabletop/feudum'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { FeudumHost } from '$lib/testing/sessionHarness.js'
import {
    GuildAreaHeight,
    GuildAreas,
    GuildAreaWidth,
    plateBox,
    spaceGeometry,
    SpaceRingFrame
} from '$lib/utils/boardGeometry.js'
import {
    pawnTarget,
    pilferTarget,
    reeveTarget,
    type BoardOffer,
    type BoardTarget,
    type BoardTargetOffer,
    type MarkerPreview
} from './boardOffer.js'
import { holds } from './boxes.js'
import { litBoxes } from './litBoxes.js'
import { MarkerFrame, previewCrossBoxes } from './ownChips.js'
import { PieceFrame } from './shownPieces.js'

const offerOf = (...targets: [BoardTarget, BoardTargetOffer][]): BoardOffer => ({
    targets: new Map(targets),
    dimsRest: true
})

describe('Contract, Pick framing: where a lit target stands, its chip and its cross with it', () => {
    let host: FeudumHost
    let state: HydratedFeudumGameState

    beforeAll(async () => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined)
        host = new FeudumHost(3)
        await host.playStartingGoods()
        await host.playStartingPawns()
        state = new HydratedFeudumGameState(structuredClone(host.state))
    })

    afterAll(() => {
        host.close()
        vi.restoreAllMocks()
    })

    it('a space is its ring; with a chip the box grows by it', () => {
        const { centre } = spaceGeometry('space.desert.3')
        const ring = {
            x: centre.x - SpaceRingFrame / 2,
            y: centre.y - SpaceRingFrame / 2,
            width: SpaceRingFrame,
            height: SpaceRingFrame
        }
        const target = 'space:space.desert.3'
        expect(litBoxes(state, offerOf([target, { role: 'lit' }]))).toEqual([
            { target, ring, box: ring, drawn: ring }
        ])
        const chip = { kind: 'role', label: 'Rule', art: [], tone: 'amber' } as const
        const [chipped] = litBoxes(state, offerOf([target, { role: 'lit', chip }]))
        expect(chipped.ring).toEqual(ring)
        expect(chipped.box.y).toBeLessThan(ring.y)
        expect(chipped.box.y + chipped.box.height).toBeCloseTo(ring.y + ring.height)
    })

    it('a piece is its own ring, at its place on the space', () => {
        const player = state.players[0]
        const pawn = player.pawns.find(({ spaceId }) => spaceId !== undefined)
        assertExists(pawn?.spaceId, 'The fixture stands a pawn on a space')
        const [{ ring }] = litBoxes(
            state,
            offerOf([pawnTarget(player.playerId, pawn.n), { role: 'lit' }])
        )
        const slots = spaceGeometry(pawn.spaceId).pieceSlots
        expect(ring.width).toBe(PieceFrame)
        expect(slots.map(({ x, y }) => [x, y])).toContainEqual([
            ring.x + PieceFrame / 2,
            ring.y + PieceFrame / 2
        ])
    })

    it('a guild board is its area; a pilfer is its good on the plate, its chip with it', () => {
        const { x, y } = GuildAreas.monk
        expect(litBoxes(state, offerOf(['guild:monk', { role: 'lit' }]))[0].ring).toEqual({
            x,
            y,
            width: GuildAreaWidth,
            height: GuildAreaHeight
        })
        const pilfer = pilferTarget('space.desert.3', 'space', 'iron')
        const chip = { kind: 'role', label: 'Pilfer iron', art: [], tone: 'amber' } as const
        const stocked = new HydratedFeudumGameState(structuredClone(host.state))
        stocked.spaces['space.desert.3'].goods.iron = 1
        const [placed] = litBoxes(stocked, offerOf([pilfer, { role: 'lit', chip }]))
        const { plate } = spaceGeometry('space.desert.3')
        expect(holds(plateBox(plate, Goods.length), placed.ring)).toBe(true)
        expect(holds(placed.box, placed.ring)).toBe(true)
        expect(placed.box.width).toBeGreaterThan(placed.ring.width)
    })

    it('only what can be pressed now: not what is picked, dimmed, or standing lit at will', () => {
        const offer = offerOf(
            ['space:space.desert.1', { role: 'picked' }],
            ['space:space.desert.2', { role: 'dimmed' }],
            ['space:space.desert.3', { role: 'lit', standing: true }]
        )
        expect(litBoxes(state, offer)).toEqual([])
    })

    it('R-4.7 what is asked on a board grown over the table has no place on the table', () => {
        const target = reeveTarget('guild.merchant.track.master')
        const onTable = (offer: BoardTargetOffer) => litBoxes(state, offerOf([target, offer]))
        expect(onTable({ role: 'lit' })).toHaveLength(1)
        expect(onTable({ role: 'lit', grown: true })).toEqual([])
    })

    it('what is drawn of it is its ring, its chip and its cross, a previewed marker’s cross with them', () => {
        const target = 'space:space.desert.3'
        const offer = offerOf([target, { role: 'lit' }])
        const [plain] = litBoxes(state, offer)
        expect(plain.drawn).toEqual(plain.ring)

        const preview: MarkerPreview = {
            spaceId: 'space.desert.3',
            role: 'serf',
            playerId: host.state.players[0].playerId,
            target,
            declines: true
        }
        const [placed] = litBoxes(state, { ...offer, previews: [preview] })
        const [cross] = previewCrossBoxes({ previews: [preview] })
        expect(cross.y + cross.height).toBeGreaterThan(plain.ring.y + plain.ring.height)
        expect(placed.drawn.y + placed.drawn.height).toBe(cross.y + cross.height)
        expect(placed.box).toEqual(plain.box)
    })

    it('a Harvest’s farm is its ring alone, as its tab stands whole wherever the view has room', () => {
        const target = 'space:space.desert.3'
        const chip = { kind: 'gain', label: 'Harvest 7', art: [], tone: 'haul' } as const
        const lit = (haul?: 'farm') =>
            litBoxes(
                state,
                offerOf([target, { role: 'lit', chip: { ...chip, ...(haul ? { haul } : {}) } }])
            )[0]
        expect(lit().drawn.y).toBeLessThan(lit().ring.y)
        expect(lit().box.y).toBeLessThan(lit().ring.y)
        expect(lit('farm').drawn).toEqual(lit('farm').ring)
        expect(lit('farm').box).toEqual(lit('farm').ring)
    })

    it('R-4.6.3 a trade’s farm counts with its goods and its ruler’s marker, and is drawn as its ring', () => {
        const id = 'space.sea.2'
        const traded = new HydratedFeudumGameState(structuredClone(host.state))
        Object.assign(traded.spaces[id].goods, { wood: 2, food: 2 })
        const chip = {
            kind: 'gain',
            label: '4 goods',
            haul: 'farm',
            tone: 'haul',
            art: [
                { kind: 'good', good: 'wood', count: 2 },
                { kind: 'good', good: 'food', count: 2 }
            ]
        } as const
        const [{ ring, box, drawn }] = litBoxes(
            traded,
            offerOf([`space:${id}`, { role: 'lit', chip }])
        )
        const { plate, ruler } = spaceGeometry(id)
        expect(drawn).toEqual(ring)
        expect(holds(box, ring)).toBe(true)
        expect(holds(box, plateBox(plate, 2))).toBe(true)
        expect(
            holds(box, {
                x: ruler.x - MarkerFrame / 2,
                y: ruler.y - MarkerFrame / 2,
                width: MarkerFrame,
                height: MarkerFrame
            })
        ).toBe(true)
    })
})
