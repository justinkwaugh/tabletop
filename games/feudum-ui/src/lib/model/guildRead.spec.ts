import { setPawns } from '@tabletop/feudum/testing'
import type { BoundingBox, RectangleDimensions } from '@tabletop/common'
import { HydratedFeudumGameState } from '@tabletop/feudum'
import { describe, expect, it } from 'vitest'
import { FeudumHost } from '$lib/testing/sessionHarness.js'
import { GuildAreaWidth, GuildBox, GuildLens } from '$lib/utils/boardGeometry.js'
import { BesideBoardRoom, ChipPress } from '$lib/utils/handLayout.js'
import {
    besideAt,
    cardOffBoards,
    cardsLap,
    ChipDrop,
    chipShiftOf,
    FeastHead,
    guildGrownOf,
    guildPairPlaceOf,
    PhonePairGap,
    PickMargin,
    readChipOf,
    ReadChipRoom,
    ReadMargin,
    SidewaysRoom,
    TabHeight
} from './guildRead.js'

const Names: Readonly<Record<string, string>> = { p1: 'Ana', p2: 'Bram', p3: 'Cleo' }

const upright = GuildBox.width / GuildBox.height

const footOf = ({ y, height }: BoundingBox) => y + height
const endOf = ({ x, width }: BoundingBox) => x + width

describe('Contract, Reading a guild, Guild and Feast: where one grown board stands, read or picked', () => {
    const slot = { x: 0, y: 200, width: 60, height: 42 }

    describe('on a desk', () => {
        const zoomRow = { x: 0, y: 491, width: 108, height: 44 }
        const map = { x: 250, y: 0, width: 600, height: 535 }

        it('is as tall as the view allows, with its chip under it, in its middle', () => {
            const view = { width: 1096, height: 535 }
            const { board } = guildGrownOf({ slot, map, view, phone: false, zoomRow }).read
            expect(board.y).toBe(ReadMargin)
            expect(footOf(board) + ReadChipRoom).toBe(view.height - ReadMargin)
            expect(board.x + board.width / 2).toBeCloseTo(view.width / 2)
            expect(board.height / board.width).toBeCloseTo(upright)
        })

        it('stands in the middle of the view wherever the table has slid', () => {
            const view = { width: 1096, height: 535 }
            const slid = { ...map, x: -270 }
            const { board } = guildGrownOf({ slot, map: slid, view, phone: false, zoomRow }).read
            expect(board.x + board.width / 2).toBeCloseTo(view.width / 2)
        })

        it('in a narrow view is no wider than the view, its foot above the zoom row', () => {
            const view = { width: 476, height: 535 }
            const { board } = guildGrownOf({ slot, map, view, phone: false, zoomRow }).read
            expect(board.x).toBeLessThan(endOf(zoomRow))
            expect(footOf(board)).toBeLessThanOrEqual(zoomRow.y - ReadMargin)
            const thin = { width: 300, height: 900 }
            const narrow = guildGrownOf({
                slot,
                map,
                view: thin,
                phone: false,
                zoomRow: { ...zoomRow, y: 856 }
            }).read.board
            expect(narrow.x).toBeCloseTo(ReadMargin)
            expect(endOf(narrow)).toBeCloseTo(thin.width - ReadMargin)
        })

        describe('in full screen, the played card at the view’s right', () => {
            const card = { width: 93, height: 177 }
            const slotFoot = 480
            const placed = (view: RectangleDimensions, size = card) => {
                const beside = { ...besideAt(view, size), y: slotFoot }
                const place = { slot, map, view, phone: false }
                return {
                    beside,
                    alone: guildGrownOf(place).read.board,
                    ...guildGrownOf({ ...place, beside })
                }
            }

            it('stands as without it where the card is clear of it', () => {
                for (const view of [
                    { width: 1024, height: 704 },
                    { width: 1440, height: 836 }
                ]) {
                    const { read, alone, beside, card: at } = placed(view)
                    expect(read.board).toEqual(alone)
                    expect(at).toEqual(beside)
                }
            })

            it('is narrower where it would lie over the card, short of it and still in the middle', () => {
                const view = { width: 768, height: 960 }
                for (const width of [card.width, 113]) {
                    const { read, alone, beside } = placed(view, { ...card, width })
                    expect(endOf(alone)).toBeGreaterThan(beside.x)
                    expect(endOf(read.board)).toBeLessThan(beside.x)
                    expect(read.board.x + read.board.width / 2).toBeCloseTo(view.width / 2)
                    expect(read.board.height / read.board.width).toBeCloseTo(upright)
                }
            })

            it('R-3.3 two cards lie one over the other only where they would cost the board more than 40 px', () => {
                const [one, both] = [77, 162]
                const boardBeside = (view: RectangleDimensions) => (width: number) =>
                    placed(view, { ...card, width }).read.board.width
                expect(cardsLap(one, both, boardBeside({ width: 768, height: 960 }))).toBe(true)
                expect(cardsLap(one, one + 20, boardBeside({ width: 768, height: 960 }))).toBe(
                    false
                )
                expect(cardsLap(one, both, boardBeside({ width: 1024, height: 704 }))).toBe(false)
                expect(cardsLap(one, both, boardBeside({ width: 1440, height: 836 }))).toBe(false)
            })
        })
    })

    describe('on an upright phone', () => {
        const view = { width: 330, height: 358 }
        const map = { x: 60, y: 0, width: 210, height: 358 }

        it('is as wide as the view less its margins, from its top, past its foot', () => {
            const { board } = guildGrownOf({
                slot,
                map,
                view,
                phone: true,
                sideways: false,
                foot: 560
            }).read
            expect(board.x).toBeCloseTo(ReadMargin)
            expect(board.y).toBe(ReadMargin)
            expect(board.width).toBeCloseTo(view.width - 2 * ReadMargin)
            expect(board.height / board.width).toBeCloseTo(upright)
            expect(footOf(board)).toBeGreaterThan(view.height)
        })

        it('over a played card keeps its width while its chip can ride up on its lower edge', () => {
            const long = (view.width - 2 * ReadMargin) * upright
            // The press on the card's foot takes 22 px of it.
            const overCard = (foot: number) =>
                guildGrownOf({
                    slot,
                    map,
                    view,
                    phone: true,
                    sideways: false,
                    foot: 900,
                    played: { x: 126, y: foot + 22 - 117, width: 77, height: 117 }
                })
            expect(overCard(ReadMargin + long + 100).chipDrop).toBe(ChipDrop)
            const tight = overCard(ReadMargin + long + 16)
            expect(tight.read.board.height).toBeCloseTo(long)
            expect(tight.chipDrop).toBeLessThan(0)
            expect(tight.chipDrop).toBeGreaterThanOrEqual(-12)
        })

        it('R-3.16.3 with a feast’s tab over it, it starts 28 px lower, as large where it has the room', () => {
            const at = (foot: number, above: number) =>
                guildGrownOf({ slot, map, view, phone: true, sideways: false, foot, above })
            const [bare, feast] = [at(900, 0), at(900, FeastHead)]
            expect(FeastHead).toBe(28)
            expect(feast.read.board).toEqual({ ...bare.read.board, y: ReadMargin + 28 })
            const [short, shorter] = [at(400, 0), at(400, FeastHead)]
            expect(shorter.read.board.y).toBe(ReadMargin + 28)
            expect(footOf(shorter.read.board)).toBeCloseTo(footOf(short.read.board))
            expect(shorter.chipDrop).toBe(short.chipDrop)
        })

        it('over the hand, or over nothing, its chip stands on its foot however much room is under it', () => {
            for (const foot of [500, 560, 900]) {
                expect(
                    guildGrownOf({ slot, map, view, phone: true, sideways: false, foot }).chipDrop
                ).toBe(-12)
            }
        })

        it('on a short one shrinks, its chip ending where it may reach to, still in the middle', () => {
            const foot = 400
            const { read, chipDrop } = guildGrownOf({
                slot,
                map,
                view,
                phone: true,
                sideways: false,
                foot
            })
            const { board } = read
            expect(footOf(board)).toBeLessThan(foot)
            expect(chipDrop).toBe(-12)
            expect(board.width).toBeLessThan(view.width - 2 * ReadMargin)
            expect(board.x + board.width / 2).toBeCloseTo(view.width / 2)
            expect(board.height / board.width).toBeCloseTo(upright)
        })
    })

    describe('held sideways', () => {
        const { head, foot: under } = SidewaysRoom
        const map = { x: 78, y: 0, width: 312, height: 311 }
        const view = { width: 468, height: 311 }

        /** One card wide: 48 px and its glow's room at each side. */
        const card = { width: 64, height: 116 }
        const rowAt = (height: number) => ({ x: 4, y: height - 36, width: 102, height: 32 })
        const lens = GuildLens.most / GuildAreaWidth

        it('R-3.16.3 with a feast’s tab over it, it stands 28 px lower and as much shorter, its card where it was', () => {
            const at = (above: number) =>
                guildGrownOf({ slot, map, view, phone: true, card, above })
            const [bare, feast] = [at(0), at(FeastHead)]
            expect(feast.read.board.y).toBe(head + 28)
            expect(footOf(feast.read.board)).toBeCloseTo(footOf(bare.read.board))
            expect(feast.read.board.height).toBeCloseTo(bare.read.board.height - 28)
            expect(feast.card).toEqual(bare.card)
        })

        it.each([
            { name: '812 x 375', between: map, seen: view, least: 180 },
            {
                name: '667 x 375',
                between: { x: 64, y: 0, width: 195, height: 282 },
                seen: { width: 323, height: 282 },
                least: 165
            }
        ])(
            'at $name the card stands 4 px inside the view’s right end, and the picked board in the view’s middle, as tall as the view',
            ({ between, seen, least }) => {
                const small = { ...slot, width: between.x }
                const placed = guildGrownOf({
                    slot: small,
                    map: between,
                    view: seen,
                    phone: true,
                    zoomRow: rowAt(seen.height),
                    card
                })
                const held = placed.card ?? { x: 0, y: 0, width: 0, height: 0 }
                const { board } = placed.read
                expect(endOf(held)).toBeCloseTo(seen.width - PickMargin)
                expect(held.y).toBe(head)
                expect(board.y).toBe(head)
                expect(board.x + board.width / 2).toBeCloseTo(seen.width / 2)
                expect(board.width).toBeGreaterThanOrEqual(least)
                expect(board.height / board.width).toBeCloseTo(upright)
                expect(endOf(board)).toBeLessThanOrEqual(held.x)
                expect(board.x).toBeGreaterThan(between.x * lens)
                expect(footOf(board)).toBeLessThanOrEqual(seen.height - under)
            }
        )

        it('its foot stands 32 px over the view’s, or over the zoom row where it would cover it', () => {
            const placed = (small: number, view: { width: number; height: number }) =>
                guildGrownOf({
                    slot: { ...slot, width: small },
                    map: { x: small, y: 0, width: view.width - 2 * small, height: view.height },
                    view,
                    phone: true,
                    zoomRow: rowAt(view.height),
                    card
                }).read.board
            expect(footOf(placed(78, view))).toBeCloseTo(view.height - under)
            const board = placed(64, { width: 323, height: 282 })
            expect(footOf(board)).toBeCloseTo(rowAt(282).y - PickMargin)
            expect(board.width).toBeCloseTo(170, 0)
        })

        it.each([1, 2, 3, 4, 5])(
            'the stars of %s seats hang clear of the zoom row, under its middle where they can',
            (seats) => {
                const width = 14 + 28 * seats
                const zoomRow = rowAt(282)
                const board = { x: 76.5, y: 2, width: 170, height: 240 }
                const shift = chipShiftOf({ board, drop: ChipDrop, width, zoomRow })
                const from = board.x + (board.width - width) / 2
                expect(from + shift).toBeGreaterThanOrEqual(endOf(zoomRow) + PickMargin)
                expect(shift > 0).toBe(from < endOf(zoomRow) + PickMargin)
                expect(from + shift + width).toBeLessThanOrEqual(323)
                for (const y of [-60, 60]) {
                    expect(
                        chipShiftOf({ board: { ...board, y }, drop: ChipDrop, width, zoomRow })
                    ).toBe(0)
                }
            }
        )

        it('short of a wider column it leaves the middle, and shrinks only where it has no room', () => {
            const beside = (width: number) =>
                guildGrownOf({
                    slot: { ...slot, width: 64 },
                    map: { x: 64, y: 0, width: 195, height: 311 },
                    view: { width: 323, height: 311 },
                    phone: true,
                    card: { ...card, width }
                }).read.board
            expect(endOf(beside(90))).toBeCloseTo(323 - PickMargin - 90)
            expect(beside(90).width).toBeCloseTo((311 - head - under) / upright)
            expect(endOf(beside(160))).toBeCloseTo(323 - PickMargin - 160)
            expect(beside(160).width).toBeLessThan(180)
            expect(beside(160).x).toBeGreaterThan(64 * lens)
        })

        it('read at rest is as tall as the room under the plate, past the view’s foot, in its middle', () => {
            const thin = { width: 468, height: 117 }
            const foot = 291
            const { board } = guildGrownOf({ slot, map, view: thin, phone: true, foot }).read
            expect(board.y).toBe(head)
            expect(footOf(board)).toBeCloseTo(foot - under)
            expect(board.x + board.width / 2).toBeCloseTo(thin.width / 2)
            expect(board.height / board.width).toBeCloseTo(upright)
        })

        describe('the played card stands clear of the small boards beside it, lit or not, in full screen its chip at its right', () => {
            const card = { x: 328, y: PickMargin, width: 136, height: 101 }
            const down = (x: number, width: number, height: number, tops: readonly number[]) =>
                tops.map((y) => ({ x, y, width, height }))

            it.each([
                { size: '812 px', boards: down(390, 78, 55, [0, 55, 110]), y: 168 },
                { size: '667 px', boards: down(404, 64, 45, [0, 46, 91]), y: 139 },
                { size: 'narrow boards', boards: down(425, 39, 55, [0, 55, 110]), y: 168 }
            ])('at $size: its head 3 px under the last of them', ({ boards, y }) => {
                expect(cardOffBoards(card, boards, 311, false)).toEqual({ ...card, y })
            })

            it('a foot that rounds up on the way still counts as clear', () => {
                const boards = down(390, 78, 42 + 2 ** -46, [0, 42.5, 85])
                expect(cardOffBoards(card, boards, 311, false).y).toBeCloseTo(130)
            })

            it('nothing beside it: in the corner', () => {
                expect(cardOffBoards(card, [], 311, false)).toEqual(card)
                expect(cardOffBoards(card, down(0, 78, 55, [0, 55, 110]), 311, false)).toEqual(card)
            })

            it('no height clear of them over the foot: clear of their middles, over that foot', () => {
                const boards = down(341, 128, 88, [0, 89, 178])
                const placed = cardOffBoards(card, boards, 210, false)
                expect(placed).toEqual({ ...card, y: 23 })
                expect(placed.y + placed.height).toBeLessThanOrEqual(210)
            })

            it('no height clear of their middles either: in the corner', () => {
                expect(
                    cardOffBoards(card, down(341, 128, 40, [0, 40, 80, 120]), 180, false)
                ).toEqual(card)
            })
        })

        describe('in its narrow column it stands clear of them too, its chip on its foot', () => {
            const { head } = SidewaysRoom
            const card = { x: 400, y: head, width: 64, height: 108 }
            const down = (x: number, width: number, height: number, tops: readonly number[]) =>
                tops.map((y) => ({ x, y, width, height }))

            it.each([
                { size: '812 px', boards: down(390, 78, 55, [0, 55, 110]), y: 168 },
                { size: '667 px', boards: down(404, 64, 45, [0, 46, 91]), y: 139 },
                { size: 'narrow boards', boards: down(425, 39, 55, [0, 55, 110]), y: 168 }
            ])('at $size: its head 3 px under the last of them', ({ boards, y }) => {
                expect(cardOffBoards(card, boards, 311, true)).toEqual({ ...card, y })
            })

            it('no height clear of them over the foot: clear of their middles, the press of the chip on its foot over that foot', () => {
                const boards = down(368, 128, 110, [0, 111])
                const placed = cardOffBoards(card, boards, 210, true)
                expect(placed).toEqual({ ...card, y: 38 })
                const chipFoot = footOf(placed) - BesideBoardRoom.foot + ChipPress / 2
                expect(chipFoot).toBeLessThan(166)
                expect(cardOffBoards(card, boards, chipFoot - 1, true)).toEqual(card)
            })

            it('two cards, and no height clear of their middles either: in the corner', () => {
                const two = { ...card, x: 340, width: 124 }
                expect(cardOffBoards(two, down(341, 128, 88, [0, 89, 178]), 210, true)).toEqual(two)
            })
        })

        it('read beside a played card stands left of it, as tall as that leaves', () => {
            const short = { width: 468, height: 210 }
            const foot = 291
            const played = { x: 208, y: 204, width: 52, height: 76 }
            const { board } = guildGrownOf({
                slot,
                map,
                view: short,
                phone: true,
                foot,
                played
            }).read
            expect(board.x).toBeGreaterThanOrEqual(SidewaysRoom.side)
            expect(endOf(board)).toBeLessThan(played.x)
            expect(board.height).toBeGreaterThan(short.height)
            expect(footOf(board) + under).toBeLessThanOrEqual(foot)
        })
    })

    it('keeps the slot it grows from', () => {
        const map = { x: 60, y: 0, width: 260, height: 140 }
        const { read } = guildGrownOf({
            slot,
            map,
            view: { width: 390, height: 844 },
            phone: true
        })
        expect(read.slot).toEqual(slot)
    })
})

describe('Contract, Guild and Feast: where the two boards of a pull or a push stand', () => {
    it('on a desk stands in the middle of the view wherever the table has slid', () => {
        const slot = { x: -280, y: 0, width: 300, height: 210 }
        const view = { width: 1096, height: 610 }
        const [first, second] = guildPairPlaceOf({
            slots: [slot, slot],
            picked: 1,
            map: { x: -270, y: 0, width: 1060, height: 610 },
            view,
            phone: false
        }).boards
        const middle = (first.board.x + endOf(second.board)) / 2
        expect(middle).toBeCloseTo(view.width / 2)
    })

    describe('on a desk in full screen, the played card at the view’s right', () => {
        const slot = { x: 0, y: 200, width: 200, height: 141 }
        const view = { width: 768, height: 960 }
        const map = { x: 0, y: 275, width: 768, height: 270 }
        const card = { width: 93, height: 177 }
        const place = { slots: [slot, slot], picked: 1, map, view, phone: false } as const
        const boardsOf = (beside?: BoundingBox) =>
            guildPairPlaceOf({ ...place, ...(beside ? { beside } : {}) }).boards.map(
                ({ board }) => board
            )

        it('they stand as without it where the card is under them', () => {
            const beside = { ...besideAt(view, card), y: 760 }
            expect(boardsOf(beside)).toEqual(boardsOf())
            expect(guildPairPlaceOf({ ...place, beside }).card).toEqual(beside)
        })

        it('they are smaller where one would lie over it, short of it and still in the middle', () => {
            const beside = { ...besideAt(view, card), y: 400 }
            const [, wide] = boardsOf()
            expect(endOf(wide)).toBeGreaterThan(beside.x)
            const [first, second] = boardsOf(beside)
            expect(endOf(second)).toBeLessThan(beside.x)
            expect((first.x + endOf(second)) / 2).toBeCloseTo(view.width / 2)
            expect(first.width).toBeCloseTo(second.width)
        })
    })

    describe('held sideways', () => {
        const slot = { x: 0, y: 0, width: 78, height: 55 }
        /** Out of full screen, at 812 and 667 px across, and in full screen. */
        const Rooms = [
            { view: { width: 468, height: 311 }, card: { width: 64, height: 111 }, least: 185 },
            { view: { width: 323, height: 282 }, card: { width: 64, height: 111 }, least: 115 },
            { view: { width: 796, height: 311 }, card: { width: 136, height: 101 }, least: 185 },
            { view: { width: 651, height: 311 }, card: { width: 136, height: 101 }, least: 180 }
        ] as const

        it.each(Rooms)(
            'in a $view.width px view they stand side by side, as large as it lets them, with room for the tab under them',
            ({ view, card, least }) => {
                const zoomRow = { x: 10, y: view.height - 34, width: 98, height: 32 }
                const map = { x: 78, y: 0, width: view.width - 156, height: view.height }
                const placing = { map, view, phone: true, sideways: true, card, zoomRow }
                const pair = guildPairPlaceOf({ ...placing, slots: [slot, slot], picked: 1 })
                const [first, second] = pair.boards.map(({ board }) => board)
                expect(pair.card).toEqual(guildGrownOf({ ...placing, slot }).card)
                expect(first.width).toBeGreaterThanOrEqual(least)
                expect(first.width).toBeCloseTo(second.width)
                expect(first.x).toBeGreaterThanOrEqual(SidewaysRoom.side)
                expect(second.x - endOf(first)).toBeCloseTo(PhonePairGap)
                expect(endOf(second)).toBeLessThanOrEqual((pair.card?.x ?? 0) + 0.001)
                expect(first.y).toBe(SidewaysRoom.head)
                expect(footOf(first)).toBeLessThanOrEqual(zoomRow.y)
                expect(footOf(first)).toBeLessThanOrEqual(view.height - ReadChipRoom)
            }
        )

        it('they stand in the middle of the view where the card leaves it, else short of the card', () => {
            const placed = (width: number) => {
                const view = { width, height: 311 }
                const map = { x: 0, y: 0, ...view }
                const card = { width: 64, height: 111 }
                const placing = { map, view, phone: true, sideways: true, card }
                return guildPairPlaceOf({ ...placing, slots: [slot, slot], picked: 0 })
            }
            const middleOf = ({ boards: [first, second] }: ReturnType<typeof placed>) =>
                (first.board.x + endOf(second.board)) / 2
            expect(middleOf(placed(796))).toBeCloseTo(398)
            const short = placed(468)
            expect(middleOf(short)).toBeLessThan(234)
            expect(endOf(short.boards[1].board)).toBeCloseTo(short.card?.x ?? 0)
        })
    })

    describe('on an upright phone', () => {
        const slot = { x: 0, y: 0, width: 161, height: 114 }
        const placing = {
            slots: [slot, slot] as const,
            map: { x: 0, y: 0, width: 330, height: 420 },
            phone: true,
            sideways: false
        }

        it.each([
            { size: '375 x 812', view: { width: 330, height: 488 }, played: 520 },
            { size: '390 x 844', view: { width: 345, height: 517 }, played: 549 }
        ])(
            'at $size both are one size, one over the other, past the view’s foot, the tab under them clear of the card’s press',
            ({ view, played: top }) => {
                const played = { x: 126, y: top, width: 77, height: 117 }
                const foot = view.height + 170
                for (const picked of [0, 1] as const) {
                    const { boards } = guildPairPlaceOf({ ...placing, picked, view, foot, played })
                    const above = boards[picked === 0 ? 1 : 0].board
                    const under = boards[picked].board
                    expect(above.y).toBe(ReadMargin)
                    expect(under.y - footOf(above)).toBeCloseTo(PhonePairGap)
                    expect(under.height).toBeCloseTo(above.height)
                    expect(under.width).toBeGreaterThanOrEqual(195)
                    expect(under.x + under.width / 2).toBeCloseTo(view.width / 2)
                    expect(footOf(under)).toBeGreaterThan(view.height)
                    expect(footOf(under) + ChipDrop + TabHeight).toBeCloseTo(footOf(played) - 22)
                }
            }
        )

        it.each([
            { room: 367, stacks: true },
            // Stacked, a lit pile's count would be under 10 px.
            { room: 300, stacks: false },
            { room: 250, stacks: false }
        ])('R-4.6.4 with no played card, a pair in $room px of room stacks: $stacks', (one) => {
            const [first, second] = guildPairPlaceOf({
                ...placing,
                picked: 1,
                view: { width: 330, height: one.room }
            }).boards
            if (one.stacks) {
                expect(first.board.y + first.board.height).toBeLessThanOrEqual(second.board.y)
                expect(second.board.x).toBeCloseTo(first.board.x)
            } else {
                expect(first.board.x + first.board.width).toBeLessThanOrEqual(second.board.x)
                expect(second.board.y).toBeCloseTo(first.board.y)
            }
            for (const { board } of [first, second]) {
                expect(board.height).toBeGreaterThanOrEqual(120)
                expect(board.y + board.height).toBeLessThanOrEqual(one.room)
            }
        })
    })
})

describe('Contract, Guild and Feast: the reward tab under the picked board', () => {
    const board = { x: 2, y: 2, width: 122, height: 172 }

    it('stands under its board’s middle where that is whole in the view', () => {
        const place = { board, drop: ChipDrop, width: 70, left: 4, right: 255 }
        expect(chipShiftOf(place)).toBe(0)
    })

    it('stands no further out than the view’s edge, nor over the played card', () => {
        const wide = { drop: ChipDrop, width: 150, left: 4, right: 255 }
        const middle = board.x + board.width / 2
        expect(middle + chipShiftOf({ ...wide, board }) - 75).toBeCloseTo(4)
        const right = { ...board, x: 134 }
        expect(right.x + 61 + chipShiftOf({ ...wide, board: right }) + 75).toBeCloseTo(255)
    })
})

describe("Contract, Reading a guild: the chip at the read area's foot", () => {
    it('R-4.5.1, R-4.5-H1 gives every seat with stars, its place first, an outranked seat faded', () => {
        const host = new FeudumHost(3)
        host.edit((edited) => {
            setPawns(edited, 'p1', ['monk'])
            setPawns(edited, 'p2', ['monk'])
            setPawns(edited, 'p3', ['monk'])
            edited.guilds.tracks.monk = {
                master: { playerId: 'p3', reeve: false },
                journeyman: { playerId: 'p1', reeve: false }
            }
        })
        const state = new HydratedFeudumGameState(structuredClone(host.state))
        const chip = readChipOf(state, 'monk', (playerId) => Names[playerId] ?? playerId)
        expect(chip).toEqual([
            { playerId: 'p3', stars: 1, faded: false, label: 'Cleo, 1 star, master' },
            { playerId: 'p1', stars: 1, faded: false, label: 'Ana, 1 star, journeyman' },
            { playerId: 'p2', stars: 1, faded: true, label: 'Bram, 1 star, outranked' }
        ])
    })

    it('is empty while no seat has a star in the guild', () => {
        const host = new FeudumHost(3)
        const state = new HydratedFeudumGameState(structuredClone(host.state))
        expect(readChipOf(state, 'noble', (playerId) => playerId)).toEqual([])
    })
})
