import { assertExists, type BoundingBox } from '@tabletop/common'
import { addPawn } from '@tabletop/feudum/testing'
import { beforeEach, describe, expect, it } from 'vitest'
import { HydratedFeudumGameState, MonsterIds, Spaces, type SpaceId } from '@tabletop/feudum'
import { atPlayingCards, type TurnTable } from '$lib/testing/turnTable.js'
import { MapArea, SpaceRingFrame, spaceGeometry } from '$lib/utils/boardGeometry.js'
import {
    pawnTarget,
    pilferTarget,
    spaceTarget,
    type BoardChip,
    type BoardOffer,
    type BoardTarget,
    type BoardTargetOffer
} from './boardOffer.js'
import { sizedOffer } from './boardChrome.js'
import { ChipHeight, chipSizesAt, PhoneAcross, sized } from './chipSize.js'
import { previewMarks, spaceChipBoxes } from './ownChips.js'
import { ChipPieceSize, chipLayout } from './chipLayout.js'
import { PieceFrame } from './shownPieces.js'
import {
    askAgainPresses,
    chipRow,
    mapChips,
    packedOffer,
    spaceChips,
    standingRings,
    type PlacedChip
} from './spaceChips.js'
import { meets } from './boxes.js'

const Off: BoardChip = { kind: 'role', label: 'off', tone: 'amber' }
const Food: BoardChip = {
    kind: 'cost',
    label: '1 food',
    tone: 'rose',
    art: [{ kind: 'good', good: 'food', count: 1 }]
}

describe('Contract, Pick conventions: how a chip writes a count', () => {
    const textsOf = (kind: BoardChip['kind'], count: number) =>
        chipLayout({
            kind,
            label: 'a count',
            tone: 'amber',
            art: [{ kind: 'shilling', count }]
        }).pieces.map(({ text }) => text)

    it('a cost of one is its picture alone, as on a tab; two or more says the number', () => {
        expect(textsOf('cost', 1)).toEqual([undefined])
        expect(textsOf('cost', 2)).toEqual(['2'])
        expect(chipLayout(Food).innerWidth).toBe(
            chipLayout({ ...Food, art: [{ kind: 'good', good: 'food' }] }).innerWidth
        )
    })

    it('a gain keeps its number, one included', () => {
        expect(textsOf('gain', 1)).toEqual(['1'])
        expect(textsOf('gain', 2)).toEqual(['2'])
    })
})

let table: TurnTable
let spaceId: SpaceId

function bareSpace(state: HydratedFeudumGameState): SpaceId {
    const bare = Spaces.find(({ id }) => {
        const space = state.spaces[id]
        const pawnHere = state.players.some(({ pawns }) =>
            pawns.some((pawn) => pawn.spaceId === id)
        )
        return !space.ruler && !space.serf && !space.landscape && !pawnHere
    })
    if (!bare) {
        throw new Error('Every space is taken')
    }
    return bare.id
}

function pawnsSharing(count: number): HydratedFeudumGameState {
    const { host, seat } = table
    host.edit((state) => {
        for (const monster of MonsterIds) {
            delete state.monsters[monster].spaceId
        }
        spaceId = bareSpace(state)
        const [first] = state.getPlayerState(seat).pawns
        first.spaceId = spaceId
        for (let more = 1; more < count; more += 1) {
            addPawn(state, seat, 'merchant', spaceId)
        }
    })
    return new HydratedFeudumGameState(structuredClone(host.state))
}

function offerOf(...chips: readonly (readonly [BoardTarget, BoardChip])[]): BoardOffer {
    const targets = new Map<BoardTarget, BoardTargetOffer>(
        chips.map(([target, chip]) => [target, { role: 'lit', chip }])
    )
    return { targets, dimsRest: true }
}

function pawnsOf(state: HydratedFeudumGameState): readonly BoardTarget[] {
    return state
        .getPlayerState(table.seat)
        .pawns.filter((pawn) => pawn.spaceId === spaceId)
        .map((pawn) => pawnTarget(table.seat, pawn.n))
}

function expectClear(placed: readonly PlacedChip[]) {
    const boxes = placed.map(({ chip, at }) => {
        const half = chipLayout(chip).width / 2
        return { left: at.x - half, right: at.x + half, top: at.y - ChipHeight / 2 }
    })
    for (const [index, box] of boxes.entries()) {
        for (const other of boxes.slice(index + 1)) {
            const meets =
                box.left < other.right &&
                other.left < box.right &&
                Math.abs(box.top - other.top) < ChipHeight
            expect(meets, `${JSON.stringify(box)} meets ${JSON.stringify(other)}`).toBe(false)
        }
    }
}

beforeEach(async () => {
    table = await atPlayingCards(['migrate'])
})

describe('Contract, Pick framing: packed chips in a view a hand has zoomed', () => {
    const Haul: BoardChip = {
        kind: 'gain',
        label: 'Harvest 7',
        tone: 'amber',
        large: true,
        art: [
            { kind: 'good', good: 'food' },
            { kind: 'good', good: 'wood' },
            { kind: 'good', good: 'iron' },
            { kind: 'total', count: 7 }
        ]
    }
    const packing = (farms: readonly SpaceId[], scale: number) => {
        const state = new HydratedFeudumGameState(structuredClone(table.host.state))
        const offer = sizedOffer(
            offerOf(...farms.map((farm) => [spaceTarget(farm), Haul] as const)),
            chipSizesAt(scale, true, true, { width: 444, height: 158 })
        )
        return { state, offer, packed: packedOffer(state, offer, true) }
    }

    it('each has its own place by its space', () => {
        const farms = ['space.sea.1', 'space.desert.3', 'space.badlands.5'] as const
        const { packed } = packing(farms, 0.5)
        expect([...(packed.packed?.places.keys() ?? [])]).toEqual(farms.map(spaceTarget))
    })

    it('as by the map’s two edges at once', () => {
        const farms = ['space.sea.2', 'space.mountain.2'] as const
        const { packed } = packing(farms, 0.5)
        expect([...(packed.packed?.places.keys() ?? [])]).toEqual(farms.map(spaceTarget))
    })

    it('six whose places can’t be told soon stand spread out, as they would with no room', () => {
        const farms = [
            'space.badlands.5',
            'space.desert.4',
            'space.island.3',
            'space.badlands.2',
            'space.forest.2',
            'space.forest.3'
        ] as const
        const { state, offer, packed } = packing(farms, 0.2715)
        expect(packed.packed).toBeUndefined()
        expect(mapChips(state, packed)).toEqual(mapChips(state, offer))
        expect(mapChips(state, packed).size).toBe(farms.length)
    })
})

describe('R-3.8.3 the merchant’s shilling on a phone held sideways', () => {
    const Farm: SpaceId = 'space.desert.4'
    const Lent: BoardChip = {
        kind: 'cost',
        label: 'Money is Influence · 1 shilling',
        tone: 'rose',
        art: [{ kind: 'shilling', count: 1 }]
    }
    const meets = (one: BoundingBox, other: BoundingBox) =>
        one.x < other.x + other.width &&
        other.x < one.x + one.width &&
        one.y < other.y + other.height &&
        other.y < one.y + one.height

    it.each<SpaceId>(['space.forest.2', 'space.forest.1'])(
        'by %s it and its red cross stand over no previewed marker and no other cross',
        (home) => {
            const { host, seat } = table
            host.edit((state) => {
                for (const pawn of state.getPlayerState(seat).pawns) {
                    delete pawn.spaceId
                }
                addPawn(state, seat, 'merchant', home)
                addPawn(state, seat, 'farmer', Farm)
            })
            const state = new HydratedFeudumGameState(structuredClone(host.state))
            const merchant = state.getPlayerState(seat).pawns.find((pawn) => pawn.spaceId === home)
            assertExists(merchant, 'The merchant stands on the space')
            const Room = { width: 444, height: 200 }
            const Views = [0.24, 0.28, 0.3, 0.33, 0.4, 0.6].flatMap(
                (scale): { scale: number; room?: typeof Room }[] => [
                    { scale },
                    { scale, room: Room }
                ]
            )
            const over: typeof Views = []
            for (const view of Views) {
                const offer = sizedOffer(
                    {
                        targets: new Map<BoardTarget, BoardTargetOffer>([
                            [spaceTarget(home), { role: 'lit' }],
                            [spaceTarget(Farm), { role: 'lit' }],
                            [
                                pawnTarget(seat, merchant.n),
                                { role: 'lit', chip: Lent, declines: true }
                            ]
                        ]),
                        dimsRest: true,
                        previews: [home, Farm].map((id) => ({
                            target: spaceTarget(id),
                            playerId: seat,
                            spaceId: id,
                            role: 'serf',
                            declines: true
                        }))
                    },
                    chipSizesAt(view.scale, true, true, view.room)
                )
                const marks = previewMarks(offer.previews ?? [])
                expect(marks).toHaveLength(4)
                const boxes = spaceChipBoxes(state, packedOffer(state, offer, true))
                expect(boxes).toHaveLength(2)
                if (boxes.some((box) => marks.some((mark) => meets(box, mark)))) {
                    over.push(view)
                }
            }
            expect(over).toEqual([])
        }
    )
})

describe('Contract, Pick conventions: a Harvest’s goods in its tab', () => {
    const haul = (size: BoardChip['size']): BoardChip => ({
        kind: 'gain',
        label: 'Harvest 7',
        tone: 'haul',
        haul: 'farm',
        art: [
            { kind: 'good', good: 'food' },
            { kind: 'good', good: 'wood' },
            { kind: 'good', good: 'iron' },
            { kind: 'total', count: 7 }
        ],
        ...(size ? { size } : {})
    })
    const startsOf = (chip: BoardChip) => chipLayout(chip).pieces.map(({ x }) => x)

    it('side by side on a desk, each 28 px across', () => {
        const chip = haul(chipSizesAt(0.75, false).haul.farm)
        const [food, wood] = startsOf(chip)
        expect(wood - food).toBeGreaterThan(ChipPieceSize)
        expect(ChipPieceSize * chipLayout(chip).scale * 0.75).toBeCloseTo(28, 0)
    })

    it('one over the next on a phone, 5 px apart, the number clear of them', () => {
        const [food, wood, iron, number] = startsOf(haul(chipSizesAt(0.5, true).haul.farm))
        expect([wood - food, iron - wood]).toEqual([5, 5])
        expect(number).toBeGreaterThan(iron + 21)
    })
})

describe('a row of chips', () => {
    it('leaves a lone chip where it wants to stand', () => {
        expect(chipRow([{ x: 40, width: 60 }])).toEqual([40])
    })

    it('parts two chips evenly about where they want to stand, in their order', () => {
        const [left = 0, right = 0] = chipRow([
            { x: -19, width: 60 },
            { x: -56, width: 60 }
        ])
        expect(right).toBeLessThan(left)
        expect(left - right).toBeGreaterThanOrEqual(60)
        expect((left + right) / 2).toBeCloseTo((-19 - 56) / 2)
    })

    it('parts three chips of different widths, none over the next', () => {
        const wanted = [
            { x: -56, width: 60 },
            { x: -19, width: 88 },
            { x: 19, width: 60 }
        ]
        const [a = 0, b = 0, c = 0] = chipRow(wanted)
        expect(b - a).toBeGreaterThanOrEqual((60 + 88) / 2)
        expect(c - b).toBeGreaterThanOrEqual((88 + 60) / 2)
    })
})

describe('R-3.6 the chips on a space its pawns share', () => {
    it('two pawns that may go off and the space they may come onto: three chips, none over another', () => {
        const state = pawnsSharing(2)
        const pawns = pawnsOf(state)
        expect(pawns).toHaveLength(2)
        const offer = offerOf(...pawns.map((pawn) => [pawn, Off] as const), [
            spaceTarget(spaceId),
            Food
        ])
        const placed = spaceChips(state, offer, spaceId)
        expect(placed.map(({ target }) => target).sort()).toEqual(
            [...pawns, spaceTarget(spaceId)].sort()
        )
        expectClear(placed)
    })

    it('three pawns that may go off: three chips in one row over the pawns, each over its own', () => {
        const state = pawnsSharing(3)
        const pawns = pawnsOf(state)
        expect(pawns).toHaveLength(3)
        const placed = spaceChips(
            state,
            offerOf(...pawns.map((pawn) => [pawn, Off] as const)),
            spaceId
        )
        expect(placed).toHaveLength(3)
        expectClear(placed)
        const slots = spaceGeometry(spaceId).pieceSlots
        const piecesTop = Math.min(...slots.slice(0, 3).map(({ y }) => y - PieceFrame / 2))
        for (const [slot, { at, chip, target }] of placed.entries()) {
            expect(target).toBe(pawns[slot])
            expect(Math.abs(at.x - slots[slot].x)).toBeLessThan(chipLayout(chip).width / 2)
            expect(at.y + ChipHeight / 2).toBeLessThanOrEqual(piecesTop)
            expect(at.y).toBe(placed[0].at.y)
        }
    })

    it('a lone pawn chip stands over its pawn, and a lone space chip over its disc, as ever', () => {
        const state = pawnsSharing(1)
        const [pawn] = pawnsOf(state)
        const slot = spaceGeometry(spaceId).pieceSlots[0]
        expect(spaceChips(state, offerOf([pawn, Off]), spaceId)).toEqual([
            { target: pawn, chip: Off, at: { x: slot.x, y: slot.y - PieceFrame / 2 - 24 } }
        ])
        const centre = spaceGeometry(spaceId).centre
        expect(spaceChips(state, offerOf([spaceTarget(spaceId), Food]), spaceId)).toEqual([
            {
                target: spaceTarget(spaceId),
                chip: Food,
                at: { x: centre.x, y: centre.y - SpaceRingFrame / 2 - 24 }
            }
        ])
    })

    it("R-3.7.1 a space's chip stands over the pawns there that take a press, though they carry no chip", () => {
        const state = pawnsSharing(2)
        const pawns = pawnsOf(state)
        const targets = new Map<BoardTarget, BoardTargetOffer>([
            ...pawns.map((pawn) => [pawn, { role: 'lit' }] as const),
            [spaceTarget(spaceId), { role: 'lit', chip: Off }]
        ])
        const [placed] = spaceChips(state, { targets, dimsRest: true }, spaceId)
        const slots = spaceGeometry(spaceId).pieceSlots.slice(0, 2)
        const piecesTop = Math.min(...slots.map(({ y }) => y - PieceFrame / 2))
        expect(placed.target).toBe(spaceTarget(spaceId))
        expect(placed.at.y + ChipHeight / 2).toBeLessThanOrEqual(piecesTop)
    })

    it('R-4.1 past four pieces, the row stands clear of the count', () => {
        const state = pawnsSharing(3)
        const pawns = pawnsOf(state)
        table.host.edit((edited) => {
            const others = edited.players.filter(({ playerId }) => playerId !== table.seat)
            for (const { playerId } of others) {
                addPawn(edited, playerId, 'knight', spaceId)
            }
        })
        const crowded = new HydratedFeudumGameState(structuredClone(table.host.state))
        const placed = spaceChips(
            crowded,
            offerOf(...pawns.map((pawn) => [pawn, Off] as const)),
            spaceId
        )
        expect(placed).toHaveLength(3)
        const count = spaceGeometry(spaceId).countChip
        for (const { at } of placed) {
            expect(at.y + ChipHeight / 2).toBeLessThan(count.y - 10)
        }
    })
})

describe('Contract, Playing a card: a large tab stays on the map', () => {
    const Haul: BoardChip = {
        kind: 'gain',
        label: 'Harvest 9',
        tone: 'amber',
        large: true,
        art: [
            { kind: 'good', good: 'food' },
            { kind: 'good', good: 'wood' },
            { kind: 'good', good: 'iron' },
            { kind: 'total', count: 9 }
        ]
    }

    it('on every space, its whole width stands inside the map, never under a guild board beside it', () => {
        const state = new HydratedFeudumGameState(structuredClone(table.host.state))
        const outside = Spaces.flatMap(({ id }) =>
            spaceChips(state, offerOf([spaceTarget(id), Haul]), id).flatMap(({ chip, at }) => {
                const half = chipLayout(chip).width / 2
                return at.x - half < MapArea.x || at.x + half > MapArea.x + MapArea.width
                    ? [id]
                    : []
            })
        )
        expect(outside).toEqual([])
    })
})

describe('R-3.7.4 several pilfers at one space stand in a column', () => {
    const Desk = chipSizesAt(0.618, false).pressed
    const Phone = chipSizesAt(0.8, true).pressed
    const goods = ['iron', 'wood', 'food'] as const
    const pilferChip = (good: (typeof goods)[number]): BoardChip => ({
        kind: 'role',
        label: `Pilfer ${good}`,
        tone: 'amber',
        art: [
            { kind: 'good', good },
            { kind: 'word', word: 'Pilfer' }
        ]
    })
    const pilfersOf = (id: SpaceId, size: typeof Desk, count = 3): BoardOffer => ({
        targets: new Map(
            goods
                .slice(0, count)
                .map((good): [BoardTarget, BoardTargetOffer] => [
                    pilferTarget(id, 'space', good),
                    { role: 'lit', declines: true, chip: sized(pilferChip(good), size) }
                ])
        ),
        dimsRest: true
    })
    const stateNow = () => {
        const state = new HydratedFeudumGameState(structuredClone(table.host.state))
        for (const { id } of Spaces) {
            for (const good of goods) {
                state.spaces[id].goods[good] = 1
            }
        }
        return state
    }

    it.each([
        ['desk', Desk, 0.618, 7],
        ['phone', Phone, 0.8, 10]
    ])('on a %s, in the offer’s order from the top, one line, apart', (_name, size, scale, gap) => {
        const chips = spaceChips(stateNow(), pilfersOf('space.desert.1', size), 'space.desert.1')
        expect(chips.map(({ target }) => target)).toEqual(
            goods.map((good) => pilferTarget('space.desert.1', 'space', good))
        )
        expect(new Set(chips.map(({ at }) => at.x)).size).toBe(1)
        const [first, second, third] = chips
        const { height } = chipLayout(first.chip)
        for (const [over, under] of [
            [first, second],
            [second, third]
        ]) {
            expect(Math.round((under.at.y - over.at.y - height) * scale)).toBe(gap)
        }
    })

    it.each([
        ['desk', Desk],
        ['phone', Phone]
    ])(
        'on a %s, at every space the column stands on the map, over none of its goods',
        (_n, size) => {
            const state = stateNow()
            for (const { id } of Spaces) {
                const offer = pilfersOf(id, size)
                const rings = standingRings(state, offer, id)
                const boxes = spaceChipBoxes(state, offer, id)
                expect(boxes).toHaveLength(6)
                for (const { x, y, width, height } of boxes) {
                    expect(x, id).toBeGreaterThanOrEqual(MapArea.x)
                    expect(y, id).toBeGreaterThanOrEqual(MapArea.y)
                    expect(x + width, id).toBeLessThanOrEqual(MapArea.x + MapArea.width)
                    expect(y + height, id).toBeLessThanOrEqual(MapArea.y + MapArea.height)
                    for (const good of goods) {
                        const ring = rings.get(pilferTarget(id, 'space', good))
                        expect(ring && meets({ x, y, width, height }, ring), id).toBe(false)
                    }
                }
            }
        }
    )
})

describe('Contract, Phone layout: a column on a phone held sideways', () => {
    it('stands where a phone held upright stands it, as large', () => {
        const state = new HydratedFeudumGameState(structuredClone(table.host.state))
        for (const { id } of Spaces) {
            for (const good of ['iron', 'wood', 'food'] as const) {
                state.spaces[id].goods[good] = 1
            }
            const [upright, sideways] = [false, true].map((low) =>
                spaceChipBoxes(
                    state,
                    {
                        targets: new Map(
                            (['iron', 'wood', 'food'] as const).map(
                                (good): [BoardTarget, BoardTargetOffer] => [
                                    pilferTarget(id, 'space', good),
                                    {
                                        role: 'lit',
                                        declines: true,
                                        chip: sized(Off, chipSizesAt(0.5036, true, low).pressed)
                                    }
                                ]
                            )
                        ),
                        dimsRest: true
                    },
                    id
                )
            )
            expect(upright.length, id).toBeGreaterThan(0)
            expect(sideways, id).toEqual(upright)
        }
    })
})

describe('Contract, Pick conventions: the chips of several spaces', () => {
    const Phone = chipSizesAt(0.35, true).pressed
    const haul: BoardChip = {
        kind: 'role',
        label: '7 goods',
        tone: 'amber',
        art: [
            { kind: 'good', good: 'food' },
            { kind: 'good', good: 'wood' },
            { kind: 'good', good: 'iron', count: 7 }
        ]
    }
    const farms = ['space.sea.2', 'space.island.3', 'space.desert.3'] as const
    const stateNow = () => new HydratedFeudumGameState(structuredClone(table.host.state))

    it('on a phone draw in to what its view holds, over no lit space and no other chip', () => {
        const offer = offerOf(...farms.map((id) => [`space:${id}`, sized(haul, Phone)] as const))
        const boxes = spaceChipBoxes(stateNow(), offer)
        expect(boxes).toHaveLength(3)
        const left = Math.min(...boxes.map(({ x }) => x))
        const right = Math.max(...boxes.map(({ x, width }) => x + width))
        expect((right - left) * 0.35).toBeLessThanOrEqual(PhoneAcross + 0.01)
        const rings = farms.map((id) => {
            const { x, y } = spaceGeometry(id).centre
            const half = SpaceRingFrame / 2
            return { x: x - half, y: y - half, width: 2 * half, height: 2 * half }
        })
        const all = [...boxes, ...rings]
        for (const [index, box] of boxes.entries()) {
            for (const other of all.filter((_box, at) => at !== index)) {
                const meet =
                    box.x < other.x + other.width &&
                    other.x < box.x + box.width &&
                    box.y < other.y + other.height &&
                    other.y < box.y + box.height
                expect(meet, farms[index]).toBe(false)
            }
        }
    })

    it('on a phone stay each by its own space where the view can’t hold the spaces together', () => {
        const apart = ['space.sea.2', 'space.desert.3'] as const
        const closer = chipSizesAt(0.6, true).pressed
        const offer = offerOf(...apart.map((id) => [`space:${id}`, sized(haul, closer)] as const))
        const boxes = spaceChipBoxes(stateNow(), offer)
        expect(boxes).toHaveLength(2)
        for (const [index, { x, width }] of boxes.entries()) {
            const { centre } = spaceGeometry(apart[index])
            expect(x, apart[index]).toBeLessThanOrEqual(centre.x)
            expect(x + width, apart[index]).toBeGreaterThanOrEqual(centre.x)
        }
    })

    it('two chips at one space too wide for a phone’s view stand one over the other', () => {
        const state = pawnsSharing(2)
        const wide: BoardChip = { kind: 'role', label: 'attack 1 to 3', tone: 'tab' }
        const offer = offerOf(...pawnsOf(state).map((pawn) => [pawn, sized(wide, Phone)] as const))
        const [over, under] = spaceChips(state, offer, spaceId)
        expect(over.at.x).toBe(under.at.x)
        expect(under.at.y - over.at.y).toBeGreaterThan(chipLayout(over.chip).height)
    })
})

describe('R-4.10.1 Contract, Pick conventions: the press of a pawn answered while its seat feeds', () => {
    const answered: BoardTargetOffer = { role: 'picked', asksAgain: true }
    const hungry: BoardTargetOffer = { role: 'lit', still: true }
    const offerOf = (state: HydratedFeudumGameState, first: BoardTargetOffer): BoardOffer => ({
        targets: new Map(
            pawnsOf(state).map((target, index) => [target, index === 0 ? first : hungry])
        ),
        dimsRest: true
    })
    const Finger = 44

    it('alone on its space it is a finger’s on a phone, and its ring’s on a desk', () => {
        const state = pawnsSharing(1)
        const [pawn] = pawnsOf(state)
        const scale = 0.5
        const reach = askAgainPresses(
            state,
            offerOf(state, answered),
            chipSizesAt(scale, true).pressed
        ).get(pawn)
        assertExists(reach, 'It is pressed')
        expect((PieceFrame + reach.left + reach.right) * scale).toBeCloseTo(Finger)
        expect((PieceFrame + reach.top + reach.bottom) * scale).toBeCloseTo(Finger)
        expect(
            askAgainPresses(state, offerOf(state, answered), chipSizesAt(scale, false).pressed).size
        ).toBe(0)
    })

    it('it gives way halfway to a hungry pawn beside it, which has no press of its own', () => {
        const state = pawnsSharing(2)
        const [pawn, beside] = pawnsOf(state)
        const presses = askAgainPresses(
            state,
            offerOf(state, answered),
            chipSizesAt(0.4, true).pressed
        )
        const [at, other] = spaceGeometry(spaceId).pieceSlots
        const apart = {
            x: Math.abs(at.x - other.x) - PieceFrame,
            y: Math.abs(at.y - other.y) - PieceFrame
        }
        const reach = presses.get(pawn)
        assertExists(reach, 'It is pressed')
        const { left, right, top, bottom } = reach
        const nearest = apart.x >= apart.y ? Math.min(left, right) : Math.min(top, bottom)
        expect(nearest).toBeCloseTo(Math.max(0, Math.max(apart.x, apart.y)) / 2)
        expect(presses.has(beside)).toBe(false)
    })

    it('a pick that asks nothing again keeps each press its ring’s', () => {
        const state = pawnsSharing(2)
        const offer = offerOf(state, { role: 'lit' })
        expect(askAgainPresses(state, offer, chipSizesAt(0.4, true).pressed).size).toBe(0)
    })
})
