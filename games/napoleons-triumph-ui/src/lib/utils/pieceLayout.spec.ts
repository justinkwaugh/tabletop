import { describe, expect, it, vi } from 'vitest'
import { assertExists, type Point } from '@tabletop/common'
import { AUSTERLITZ, Side, type Face } from '@tabletop/napoleons-triumph'
import {
    TestGame,
    arrangeBattlefield,
    artillery,
    cavalry,
    guard,
    infantry
} from '@tabletop/napoleons-triumph/testing'
import { BoardView, toView, viewRotation } from './boardView.js'
import { APPROACH_GEOMETRY, LOCALE_GEOMETRY } from '$lib/map/boardGeometry.js'
import { BLOCK_LENGTH, BLOCK_THICKNESS, blockSamples, coveredBy } from './blockShape.js'
import { boxSamples } from './orientedBox.js'
import { BAR_HALF_THICKNESS, layoutPieces, type BlockSprite } from './pieceLayout.js'
import { insidePolygon } from './polygon.js'
import { approachBarBox, targetBarBox } from './targetBar.js'

// Counts the layout's point-in-locale tests, a measure of its work that does not depend on the machine.
vi.mock('./polygon.js', async (importOriginal) => {
    const polygon = await importOriginal<typeof import('./polygon.js')>()
    return { ...polygon, insidePolygon: vi.fn(polygon.insidePolygon) }
})

const LOCALE = 94

const CORPS = ['langeron', 'dokhturov', 'kollowrath', 'miloradovich', 'liechtenstein', 'bagration']

function cornersOf(block: BlockSprite): Point[] {
    const radians = (block.angle * Math.PI) / 180
    const along = {
        x: (Math.cos(radians) * BLOCK_LENGTH) / 2,
        y: (Math.sin(radians) * BLOCK_LENGTH) / 2
    }
    const across = {
        x: (-Math.sin(radians) * BLOCK_THICKNESS) / 2,
        y: (Math.cos(radians) * BLOCK_THICKNESS) / 2
    }
    return [-1, 1].flatMap((end) =>
        [-1, 1].map((side) => ({
            x: block.centre.x + end * along.x + side * across.x,
            y: block.centre.y + end * along.y + side * across.y
        }))
    )
}

function topOf(block: BlockSprite): Point {
    const radians = (block.angle * Math.PI) / 180
    return { x: Math.sin(radians), y: -Math.cos(radians) }
}

function corps(locale: number, commanderId: string, units: number) {
    return Array.from({ length: units }, (_, index) => ({
        id: `${commanderId}-${index}`,
        side: Side.Allied,
        face: infantry(2),
        locale,
        commanderId
    }))
}

function corpsInReserve(locale: number, commanderId: string, units: number) {
    const game = new TestGame()
    game.deployBoth()
    arrangeBattlefield(game, corps(locale, commanderId, units))
    return game
}

function blocking(view: BoardView) {
    const game = new TestGame()
    game.deployBoth()
    const neighbours = game.hydrated.map
        .passableApproachesOf(LOCALE)
        .map((approach) => approach.neighbour)
    arrangeBattlefield(
        game,
        neighbours.flatMap((facing) => [
            { id: `inf-${facing}`, side: Side.Allied, face: infantry(2), locale: LOCALE, facing },
            { id: `cav-${facing}`, side: Side.Allied, face: cavalry(1), locale: LOCALE, facing }
        ])
    )
    const sprites = layoutPieces(game.hydrated, { rotation: viewRotation(view) })
    return sprites.flatMap((sprite) => sprite.blocks)
}

describe('units blocking an approach', () => {
    it('front it from inside their locale, whichever side of the locale it is on', () => {
        const blocks = blocking(BoardView.North)
        expect(blocks.length).toBeGreaterThan(4)
        for (const block of blocks) {
            const approach = block.unit.position?.approach
            expect(approach).toBeDefined()
            if (approach === undefined) continue
            const bar = APPROACH_GEOMETRY[approach]
            const top = topOf(block)
            expect(top.x * bar.inward.x + top.y * bar.inward.y).toBeCloseTo(-1)
            const inside =
                (block.centre.x - bar.centre.x) * bar.inward.x +
                (block.centre.y - bar.centre.y) * bar.inward.y
            expect(inside).toBeGreaterThan(0)
        }
    })

    it('show their front rank whole, with the ranks behind it tucked under', () => {
        const game = new TestGame()
        game.deployBoth()
        const [facing] = game.hydrated.map
            .passableApproachesOf(LOCALE)
            .map((approach) => approach.neighbour)
        arrangeBattlefield(
            game,
            ['first', 'second', 'third'].map((id) => ({
                id,
                side: Side.Allied,
                face: infantry(2),
                locale: LOCALE,
                facing,
                commanderId: 'langeron'
            }))
        )
        const [corps] = layoutPieces(game.hydrated)
        const bar = APPROACH_GEOMETRY[game.hydrated.map.approachBetween(LOCALE, facing).id]
        const behindTheBar = corps.blocks.map(
            (block) =>
                (block.centre.x - bar.centre.x) * bar.inward.x +
                (block.centre.y - bar.centre.y) * bar.inward.y
        )
        expect(behindTheBar).toEqual(behindTheBar.toSorted((a, b) => b - a))
        expect(corps.blocks.at(-1)?.unit.id).toBe('first')
    })

    it('stand side by side on a wide approach, each group in its own file at the bar', () => {
        const game = new TestGame()
        game.deployBoth()
        const map = game.hydrated.map
        const wide = map.allLocales
            .flatMap((locale) => map.passableApproachesOf(locale.id))
            .find((approach) => approach.wide)
        assertExists(wide, 'The board has wide approaches')
        const corps = (commanderId: string, ids: string[]) =>
            ids.map((id) => ({
                id,
                side: Side.Allied,
                face: infantry(2),
                locale: wide.locale,
                facing: wide.neighbour,
                commanderId
            }))
        arrangeBattlefield(game, [
            ...corps('langeron', ['l1', 'l2', 'l3']),
            ...corps('dokhturov', ['d1', 'd2'])
        ])
        const bar = APPROACH_GEOMETRY[wide.id]
        const radians = (bar.angle * Math.PI) / 180
        const alongBar = (block: BlockSprite) =>
            (block.centre.x - bar.centre.x) * Math.cos(radians) +
            (block.centre.y - bar.centre.y) * Math.sin(radians)
        const behindBar = (block: BlockSprite) =>
            (block.centre.x - bar.centre.x) * bar.inward.x +
            (block.centre.y - bar.centre.y) * bar.inward.y

        const sprites = layoutPieces(game.hydrated)
        expect(sprites).toHaveLength(2)
        const fronts = sprites.map((sprite) => sprite.blocks[sprite.blocks.length - 1])
        expect(behindBar(fronts[0])).toBeCloseTo(behindBar(fronts[1]))
        expect(Math.abs(alongBar(fronts[0]) - alongBar(fronts[1]))).toBeGreaterThan(BLOCK_LENGTH)
        for (const sprite of sprites) {
            for (const block of sprite.blocks) {
                expect(alongBar(block)).toBeCloseTo(alongBar(sprite.blocks[0]))
            }
        }
    })

    it('carry their flag at the top of the stack as the board is turned, clear of every block', () => {
        for (const view of [BoardView.North, BoardView.French, BoardView.Allied]) {
            const rotation = viewRotation(view)
            const game = new TestGame()
            game.deployBoth()
            const neighbours = game.hydrated.map
                .passableApproachesOf(LOCALE)
                .map((approach) => approach.neighbour)
            arrangeBattlefield(
                game,
                neighbours.flatMap((facing, index) =>
                    ['a', 'b', 'c'].map((unit) => ({
                        id: `${facing}-${unit}`,
                        side: Side.Allied,
                        face: infantry(2),
                        locale: LOCALE,
                        facing,
                        commanderId: CORPS[index]
                    }))
                )
            )
            const sprites = layoutPieces(game.hydrated, { rotation })
            expect(sprites.length).toBeGreaterThan(2)
            for (const sprite of sprites) {
                const feet = sprite.flagFeetByPreference
                assertExists(feet, 'A corps has places for its flag')
                const tops = sprite.blocks
                    .flatMap(cornersOf)
                    .map((corner) => toView(corner, rotation).y)
                expect(toView(feet[0], rotation).y).toBeCloseTo(Math.min(...tops))
                expect(feet.length).toBeGreaterThan(1)
                for (const foot of feet) {
                    expect(Math.hypot(foot.x - feet[0].x, foot.y - feet[0].y)).toBeLessThanOrEqual(
                        BLOCK_LENGTH + 0.5
                    )
                }
            }
        }
    })

    it('keep that facing however the board is turned', () => {
        const angles = (view: BoardView) => blocking(view).map((block) => block.angle)
        expect(angles(BoardView.French)).toEqual(angles(BoardView.North))
        expect(angles(BoardView.Allied)).toEqual(angles(BoardView.North))
    })
})

describe('groups filed one behind another on an approach', () => {
    const GAP = 10

    it('stand a clear gap apart, so a detached unit behind a corps is not read as part of it', () => {
        const game = new TestGame()
        game.deployBoth()
        const { map } = game.hydrated
        for (const facing of map
            .passableApproachesOf(LOCALE)
            .map((approach) => approach.neighbour)) {
            arrangeBattlefield(game, [
                ...[0, 1, 2, 3].map((index) => ({
                    id: `corps-${index}`,
                    side: Side.Allied,
                    face: infantry(2),
                    locale: LOCALE,
                    facing,
                    commanderId: 'langeron'
                })),
                {
                    id: 'other-0',
                    side: Side.Allied,
                    face: infantry(2),
                    locale: LOCALE,
                    facing,
                    commanderId: 'dokhturov'
                },
                { id: 'loose', side: Side.Allied, face: cavalry(3), locale: LOCALE, facing }
            ])
            const bar = APPROACH_GEOMETRY[map.approachBetween(LOCALE, facing).id]
            const along = {
                x: Math.cos((bar.angle * Math.PI) / 180),
                y: Math.sin((bar.angle * Math.PI) / 180)
            }
            const placed = layoutPieces(game.hydrated, { rotation: 0 }).flatMap((sprite) =>
                sprite.blocks.map((block) => ({
                    group: sprite.group.key,
                    inward:
                        (block.centre.x - bar.centre.x) * bar.inward.x +
                        (block.centre.y - bar.centre.y) * bar.inward.y,
                    sideways:
                        (block.centre.x - bar.centre.x) * along.x +
                        (block.centre.y - bar.centre.y) * along.y
                }))
            )
            let filedBehind = 0
            for (const block of placed) {
                for (const other of placed) {
                    const sameFile = Math.abs(block.sideways - other.sideways) < 1
                    if (block.group !== other.group && sameFile && other.inward > block.inward) {
                        filedBehind += 1
                        expect(other.inward - block.inward).toBeGreaterThanOrEqual(
                            BLOCK_THICKNESS + GAP - 0.01
                        )
                    }
                }
            }
            expect(filedBehind).toBeGreaterThan(0)
        }
    })
})

describe('a corps in reserve', () => {
    const SHARED = 64

    function sharing(withBlockers: boolean) {
        const game = new TestGame()
        game.deployBoth()
        const map = game.hydrated.map
        const wide = map.passableApproachesOf(SHARED).find((approach) => approach.wide)
        assertExists(wide, 'The locale has a wide approach')
        const corps = (commanderId: string, count: number, facing?: number) =>
            Array.from({ length: count }, (_, index) => ({
                id: `${commanderId}-${index}`,
                side: Side.French,
                face: infantry(2),
                locale: SHARED,
                facing,
                commanderId
            }))
        arrangeBattlefield(game, [
            ...(withBlockers ? corps('lannes', 5, wide.neighbour) : []),
            ...corps('murat', 4)
        ])
        const sprites = layoutPieces(game.hydrated)
        const of = (commanderId: string) =>
            sprites.find((sprite) => sprite.group.commander?.id === commanderId)?.blocks ?? []
        return { blockers: of('lannes'), reserve: of('murat') }
    }

    it('gathers on the locale’s anchor when nothing is in its way', () => {
        const { reserve } = sharing(false)
        const { anchor } = LOCALE_GEOMETRY[SHARED]
        const middle = {
            x: reserve.reduce((sum, block) => sum + block.centre.x, 0) / reserve.length,
            y: reserve.reduce((sum, block) => sum + block.centre.y, 0) / reserve.length
        }
        expect(middle.x).toBeCloseTo(anchor.x)
        expect(middle.y).toBeCloseTo(anchor.y)
    })

    it('stands aside, inside its locale, from a corps blocking one of the approaches', () => {
        const { blockers, reserve } = sharing(true)
        expect(blockers).toHaveLength(5)
        expect(reserve).toHaveLength(4)
        const overlapping = reserve.flatMap(blockSamples).filter(coveredBy(blockers))
        expect(overlapping).toEqual([])
        const crowding = reserve.flatMap(blockSamples).filter(coveredBy(blockers, 9.5))
        expect(crowding).toEqual([])
        const { outline } = LOCALE_GEOMETRY[SHARED]
        for (const block of reserve) {
            expect(insidePolygon(block.centre, outline)).toBe(true)
        }
    })
})

describe('a reserve of several groups in a locale long across the screen', () => {
    const NARROW = 93

    function crowded() {
        const game = new TestGame()
        game.deployBoth()
        const map = game.hydrated.map
        const beyond = (approach: number) => map.approach(approach).neighbour
        const allied = (id: string, face: Face, facing?: number, commanderId?: string) => ({
            id,
            side: Side.Allied,
            face,
            locale: NARROW,
            facing,
            commanderId
        })
        arrangeBattlefield(game, [
            allied('blocking-322', infantry(2), beyond(322)),
            allied('blocking-283', infantry(2), beyond(283)),
            allied('blocking-321', infantry(2), beyond(321)),
            allied('langeron-0', infantry(2), undefined, 'langeron'),
            allied('liechtenstein-0', infantry(1), undefined, 'liechtenstein'),
            allied('liechtenstein-1', infantry(1), undefined, 'liechtenstein'),
            allied('detached', cavalry(2))
        ])
        return layoutPieces(game.hydrated, { rotation: viewRotation(BoardView.Allied) })
    }

    function reserve() {
        return crowded().filter((sprite) => sprite.group.position.approach === undefined)
    }

    it('keeps every block of it inside its locale', () => {
        const { outline } = LOCALE_GEOMETRY[NARROW]
        const blocks = reserve().flatMap((sprite) => sprite.blocks)
        expect(blocks).toHaveLength(4)
        for (const block of blocks) {
            expect(insidePolygon(block.centre, outline)).toBe(true)
        }
    })

    it('stands its groups side by side where one column would not fit', () => {
        const rotation = viewRotation(BoardView.Allied)
        const across = (commanderId: string) => {
            const sprite = reserve().find((sprite) => sprite.group.commander?.id === commanderId)
            assertExists(sprite, `${commanderId} stands in reserve`)
            return toView(sprite.centre, rotation).x
        }
        expect(Math.abs(across('langeron') - across('liechtenstein'))).toBeGreaterThanOrEqual(
            BLOCK_LENGTH
        )
    })
})

// From a reported game: Bessières' corps and a detached cavalry block in reserve at locale 43 stood one
// above the other, the corps against the bar of the approach to 56, and was read as blocking it.
describe("a reserve beside its locale's approaches", () => {
    const SMALL = 43

    function laidOut() {
        const game = new TestGame()
        game.deployBoth()
        const french = (id: string, face: Face, commanderId?: string) => ({
            id,
            side: Side.French,
            face,
            locale: SMALL,
            commanderId
        })
        arrangeBattlefield(game, [
            french('F24', infantry(2), 'bessieres'),
            french('F25', infantry(3), 'bessieres'),
            french('F35', infantry(2), 'bessieres'),
            french('F36', infantry(3), 'bessieres'),
            french('F18', cavalry(2))
        ])
        const sprites = layoutPieces(game.hydrated, { rotation: viewRotation(BoardView.French) })
        return { game, blocks: sprites.flatMap((sprite) => sprite.blocks) }
    }

    it('stands clear of the bar of the approach to 56, which lies level with it', () => {
        const { game, blocks } = laidOut()
        expect(blocks).toHaveLength(5)
        const toward56 = game.hydrated.map.approachBetween(SMALL, 56).id
        const bar = approachBarBox(toward56, BAR_HALF_THICKNESS)
        expect(boxSamples(bar).filter(coveredBy(blocks, 5))).toEqual([])
        const { outline } = LOCALE_GEOMETRY[SMALL]
        for (const block of blocks) {
            expect(insidePolygon(block.centre, outline)).toBe(true)
        }
    })

    // From reported games: an impassable border has no bar drawn, and a reserve in a locale with one
    // left the whole table blank.
    it('stands in a locale with an impassable border, which has no bar to keep clear of', () => {
        const withImpassableBorder = Object.keys(LOCALE_GEOMETRY)
            .map(Number)
            .filter((locale) =>
                AUSTERLITZ.approachesOf(locale).some((approach) => approach.impassable)
            )
        expect(withImpassableBorder).toContain(58)
        for (const locale of withImpassableBorder) {
            const placed = new TestGame()
            placed.deployBoth()
            arrangeBattlefield(placed, [
                { id: 'F24', side: Side.French, face: infantry(2), locale }
            ])
            for (const view of Object.values(BoardView)) {
                const blocks = layoutPieces(placed.hydrated, {
                    rotation: viewRotation(view)
                }).flatMap((sprite) => sprite.blocks)
                expect(blocks.map((block) => block.unit.id)).toContain('F24')
            }
        }
    })
})

// From a reported game: four Allied corps in reserve at locale 63 made every layout of the turned
// board take over 100 ms there, and every tap waited for several.
describe('a reserve that cannot stand at its anchor', () => {
    const CROWDED = 63

    function laidOut() {
        const game = new TestGame()
        game.deployBoth()
        const sizes = { bagration: 3, constantine: 6, kollowrath: 3, prebyshevsky: 3 }
        arrangeBattlefield(
            game,
            Object.entries(sizes).flatMap(([commanderId, units]) =>
                corps(CROWDED, commanderId, units)
            )
        )
        return () => layoutPieces(game.hydrated, { rotation: viewRotation(BoardView.Allied) })
    }

    it('keeps every block of it inside its locale', () => {
        const { outline } = LOCALE_GEOMETRY[CROWDED]
        const blocks = laidOut()().flatMap((sprite) => sprite.blocks)
        expect(blocks).toHaveLength(15)
        for (const block of blocks) {
            expect(insidePolygon(block.centre, outline)).toBe(true)
        }
    })

    it('gives up on dear spots instead of costing every one in full', () => {
        const layout = laidOut()
        vi.mocked(insidePolygon).mockClear()
        layout()
        expect(vi.mocked(insidePolygon).mock.calls.length).toBeLessThan(100_000)
    })
})

describe('stacks short of room', () => {
    const SMALL = 110
    const ROOMY = 94

    function stackIn(locale: number, looseLocales: number[] = []) {
        const game = corpsInReserve(locale, 'langeron', 5)
        const [stack] = layoutPieces(game.hydrated, { rotation: 0, looseLocales })
        const [first, second] = stack.blocks
        const spacing = Math.hypot(
            second.centre.x - first.centre.x,
            second.centre.y - first.centre.y
        )
        return { closedUp: stack.closedUp, spacing, blocks: stack.blocks }
    }

    it('close up in a small locale, each block lying over part of the next', () => {
        const stack = stackIn(SMALL)
        expect(stack.closedUp).toBe(true)
        expect(stack.spacing).toBeLessThan(BLOCK_THICKNESS)
    })

    it('stand a full block apart where there is room', () => {
        const stack = stackIn(ROOMY)
        expect(stack.closedUp).toBe(false)
        expect(stack.spacing).toBeGreaterThan(BLOCK_THICKNESS)
    })

    it('spread to a full block apart when their locale is laid out loose', () => {
        const stack = stackIn(SMALL, [SMALL])
        expect(stack.closedUp).toBe(false)
        expect(stack.spacing).toBe(stackIn(ROOMY).spacing)
    })

    it('draw the top block whole and last, with each block under it showing its lower edge', () => {
        const stack = stackIn(SMALL)
        const lowestOnTheBoard = stack.blocks.toSorted((a, b) => b.centre.y - a.centre.y)
        expect(stack.blocks).toEqual(lowestOnTheBoard)
        expect(stack.blocks.at(-1)?.unit.id).toBe('langeron-0')
    })
})

describe('a reserve spread out', () => {
    function beforeAndSpread(game: TestGame, locale: number, view: BoardView) {
        const reserve = (looseLocales: number[]) =>
            layoutPieces(game.hydrated, { rotation: viewRotation(view), looseLocales }).filter(
                (sprite) => sprite.group.position.approach === undefined
            )
        return { before: reserve([]), spread: reserve([locale]) }
    }

    function moveOf(game: TestGame, locale: number, view: BoardView) {
        const { before, spread } = beforeAndSpread(game, locale, view)
        return Math.hypot(
            spread[0].centre.x - before[0].centre.x,
            spread[0].centre.y - before[0].centre.y
        )
    }

    function besideBlockers(locale: number, facing: number) {
        const game = new TestGame()
        game.deployBoth()
        arrangeBattlefield(game, [
            { id: 'reserve', side: Side.Allied, face: infantry(2), locale },
            ...corps(locale, 'blocking', 4).map((unit) => ({
                ...unit,
                facing,
                commanderId: undefined
            }))
        ])
        return game
    }

    // From a reported game: tapping Miloradovich's corps at locale 106 moved it a block's length away.
    it('opens where it stood closed up, over an approach bar it was clear of', () => {
        const game = corpsInReserve(106, 'miloradovich', 7)
        const { before, spread } = beforeAndSpread(game, 106, BoardView.French)
        expect(before[0].closedUp).toBe(true)
        expect(spread[0].closedUp).toBe(false)
        expect(moveOf(game, 106, BoardView.French)).toBeCloseTo(0)
    })

    it('stays aside from an approach bar it stood aside from already', () => {
        expect(moveOf(corpsInReserve(18, 'langeron', 2), 18, BoardView.North)).toBeCloseTo(0)
    })

    it('makes way for blockers that spread over it by no more than it must', () => {
        const game = besideBlockers(40, 53)
        const { spread } = beforeAndSpread(game, 40, BoardView.North)
        const blockers = layoutPieces(game.hydrated, { rotation: 0, looseLocales: [40] })
            .filter((sprite) => sprite.group.position.approach !== undefined)
            .flatMap((sprite) => sprite.blocks)
        const reserve = spread.flatMap((sprite) => sprite.blocks)
        expect(reserve.flatMap(blockSamples).filter(coveredBy(blockers))).toEqual([])
        const move = moveOf(game, 40, BoardView.North)
        expect(move).toBeGreaterThan(0)
        expect(move).toBeLessThan(BLOCK_THICKNESS)
    })

    it('keeps inside its locale what its anchor can hold there', () => {
        const game = new TestGame()
        game.deployBoth()
        arrangeBattlefield(game, [...corps(167, 'langeron', 6), ...corps(167, 'dokhturov', 2)])
        const { spread } = beforeAndSpread(game, 167, BoardView.Allied)
        const { outline } = LOCALE_GEOMETRY[167]
        const blocks = spread.flatMap((sprite) => sprite.blocks)
        expect(blocks).toHaveLength(8)
        for (const block of blocks) {
            expect(insidePolygon(block.centre, outline)).toBe(true)
        }
    })

    it('stands clear of the target bar of an offered approach', () => {
        const game = corpsInReserve(106, 'miloradovich', 7)
        const offered = game.hydrated.map.approachBetween(106, 121).id
        const coveredWhenOffered = (offeredApproaches: number[]) => {
            const blocks = layoutPieces(game.hydrated, {
                rotation: viewRotation(BoardView.French),
                looseLocales: [106],
                offeredApproaches
            }).flatMap((sprite) => sprite.blocks)
            return boxSamples(targetBarBox(offered)).filter(coveredBy(blocks))
        }
        expect(coveredWhenOffered([])).not.toEqual([])
        expect(coveredWhenOffered([offered])).toEqual([])
    })
})

describe('a corps fronting an approach of a locale short of depth', () => {
    const SHALLOW = { locale: 121, facing: 120 }

    function fronting(reserve: boolean) {
        const game = new TestGame()
        game.deployBoth()
        arrangeBattlefield(game, [
            ...Array.from({ length: 5 }, (_, index) => ({
                id: `inf-${index}`,
                side: Side.Allied,
                face: infantry(2),
                commanderId: 'dokhturov',
                ...SHALLOW
            })),
            ...(reserve
                ? [{ id: 'held-back', side: Side.Allied, face: cavalry(1), locale: SHALLOW.locale }]
                : [])
        ])
        const corps = layoutPieces(game.hydrated, { rotation: 0 }).find(
            (sprite) => sprite.group.commander !== undefined
        )
        assertExists(corps, 'Expected the corps to be laid out')
        return corps
    }

    it('stands a full block apart, inside the locale, when it has the locale to itself', () => {
        const corps = fronting(false)
        const { outline } = LOCALE_GEOMETRY[SHALLOW.locale]
        expect(corps.closedUp).toBe(false)
        for (const block of corps.blocks) {
            for (const corner of cornersOf(block)) {
                expect(insidePolygon(corner, outline)).toBe(true)
            }
        }
    })

    it('closes up short of the middle of the locale when anything else stands there', () => {
        expect(fronting(true).closedUp).toBe(true)
    })
})

describe('the order of a player’s own pieces in a stack', () => {
    const AS_DEALT: Face[] = [
        artillery(),
        cavalry(1),
        infantry(2),
        guard(),
        cavalry(3),
        infantry(3)
    ]
    const IN_ORDER: Face[] = [
        guard(),
        infantry(3),
        infantry(2),
        cavalry(3),
        cavalry(1),
        artillery()
    ]
    const VIEWS = [BoardView.North, BoardView.French, BoardView.Allied]

    function corps(facing: number | undefined, view: BoardView, readBy: Side | undefined) {
        const game = new TestGame()
        game.deployBoth()
        arrangeBattlefield(
            game,
            AS_DEALT.map((face, index) => ({
                id: `unit-${index}`,
                side: Side.Allied,
                face,
                locale: LOCALE,
                facing,
                commanderId: 'langeron'
            }))
        )
        const rotation = viewRotation(view)
        const [stack] = layoutPieces(game.hydrated, {
            rotation,
            readBy: readBy && game.playerOf(readBy)
        })
        return { stack, rotation, map: game.hydrated.map }
    }

    const facesOf = (blocks: BlockSprite[]) => blocks.map((block) => block.unit.face)

    it('runs Guard, infantry, cavalry, artillery from the top of a reserve stack down, the strongest first, however the board is turned', () => {
        for (const view of VIEWS) {
            const { stack, rotation } = corps(undefined, view, Side.Allied)
            const topDown = stack.blocks.toSorted(
                (a, b) => toView(a.centre, rotation).y - toView(b.centre, rotation).y
            )
            expect(facesOf(topDown)).toEqual(IN_ORDER)
            expect(stack.group.units.map((unit) => unit.face)).toEqual(IN_ORDER)
        }
    })

    it('is left as it stands for anyone else, who must learn nothing from it', () => {
        for (const readBy of [Side.French, undefined]) {
            const { stack } = corps(undefined, BoardView.North, readBy)
            expect(stack.group.units.map((unit) => unit.face)).toEqual(AS_DEALT)
        }
    })

    it('runs from the top of the screen down in a file standing upright, and from inside the locale out to the bar in one lying level', () => {
        const { map } = corps(undefined, BoardView.North, Side.Allied)
        const neighbours = map.passableApproachesOf(LOCALE).map((approach) => approach.neighbour)
        const seen = { upright: 0, level: 0 }
        for (const view of VIEWS) {
            for (const facing of neighbours) {
                const { stack, rotation } = corps(facing, view, Side.Allied)
                const bar = APPROACH_GEOMETRY[map.approachBetween(LOCALE, facing).id]
                const onScreen = (point: Point) => toView(point, rotation)
                const [front, behind] = stack.blocks.toSorted(
                    (a, b) => fromTheBar(a, bar.centre) - fromTheBar(b, bar.centre)
                )
                const along = {
                    x: onScreen(behind.centre).x - onScreen(front.centre).x,
                    y: onScreen(behind.centre).y - onScreen(front.centre).y
                }
                const upright = Math.abs(along.y) >= Math.abs(along.x)
                const asRead = upright
                    ? stack.blocks.toSorted((a, b) => onScreen(a.centre).y - onScreen(b.centre).y)
                    : stack.blocks.toSorted(
                          (a, b) => fromTheBar(b, bar.centre) - fromTheBar(a, bar.centre)
                      )
                expect(facesOf(asRead)).toEqual(IN_ORDER)
                seen[upright ? 'upright' : 'level'] += 1
            }
        }
        expect(seen.upright).toBeGreaterThan(0)
        expect(seen.level).toBeGreaterThan(0)
    })
})

describe('the units an opponent has committed to an attack', () => {
    const VIEWS = [BoardView.North, BoardView.French, BoardView.Allied]
    const CHOSEN = ['unit-4', 'unit-1', 'unit-3']
    const OTHERS = ['unit-0', 'unit-2', 'unit-5']

    function corps(facing: number | undefined, view: BoardView, readBy: Side, towards: number) {
        const game = new TestGame()
        game.deployBoth()
        arrangeBattlefield(
            game,
            Array.from({ length: 6 }, (_, index) => ({
                id: `unit-${index}`,
                side: Side.Allied,
                face: infantry(2),
                locale: LOCALE,
                facing,
                commanderId: 'langeron'
            }))
        )
        const rotation = viewRotation(view)
        const approach = game.hydrated.map.approachBetween(LOCALE, towards).id
        const [stack] = layoutPieces(game.hydrated, {
            rotation,
            readBy: game.playerOf(readBy),
            singledOut: [{ towards: APPROACH_GEOMETRY[approach].centre, unitIds: CHOSEN }]
        })
        return { stack, bar: APPROACH_GEOMETRY[approach], rotation }
    }

    const neighboursOf = () => {
        const game = new TestGame()
        return game.hydrated.map.passableApproachesOf(LOCALE).map((approach) => approach.neighbour)
    }
    const idsOf = (blocks: BlockSprite[]) => blocks.map((block) => block.unit.id)

    it('stand nearest the bar in a stack blocking the approach, in the order given, wherever they were', () => {
        for (const view of VIEWS) {
            for (const towards of neighboursOf()) {
                const { stack, bar } = corps(towards, view, Side.French, towards)
                const nearestFirst = stack.blocks.toSorted(
                    (a, b) => fromTheBar(a, bar.centre) - fromTheBar(b, bar.centre)
                )
                expect(idsOf(nearestFirst)).toEqual([...CHOSEN, ...OTHERS])
            }
        }
    })

    it('stand at the end of a reserve stack that is towards the approach on screen, the first of them outermost', () => {
        const seen = { top: 0, bottom: 0 }
        for (const view of VIEWS) {
            for (const towards of neighboursOf()) {
                const { stack, bar, rotation } = corps(undefined, view, Side.French, towards)
                const topDown = stack.blocks.toSorted(
                    (a, b) => toView(a.centre, rotation).y - toView(b.centre, rotation).y
                )
                const anchor = toView(LOCALE_GEOMETRY[LOCALE].anchor, rotation)
                const below = toView(bar.centre, rotation).y > anchor.y
                expect(idsOf(below ? topDown.toReversed() : topDown)).toEqual([
                    ...CHOSEN,
                    ...OTHERS
                ])
                seen[below ? 'bottom' : 'top'] += 1
            }
        }
        expect(seen.top).toBeGreaterThan(0)
        expect(seen.bottom).toBeGreaterThan(0)
    })

    it('stay where the owner reads them in the owner’s own view', () => {
        const [towards] = neighboursOf()
        const { stack } = corps(undefined, BoardView.North, Side.Allied, towards)
        expect(stack.group.units.map((unit) => unit.id)).toEqual(
            Array.from({ length: 6 }, (_, index) => `unit-${index}`)
        )
    })
})

function fromTheBar(block: BlockSprite, barCentre: Point): number {
    return Math.hypot(block.centre.x - barCentre.x, block.centre.y - barCentre.y)
}

describe('pieces in a locale with approaches on offer as targets', () => {
    const CROWDED = 142
    const HELD = 467
    const OPEN = 477

    function crowded(offeredApproaches: number[]) {
        const game = new TestGame()
        game.deployBoth()
        const map = game.hydrated.map
        const facingAcross = (approachId: number) => {
            const approach = map
                .passableApproachesOf(CROWDED)
                .find((candidate) => candidate.id === approachId)
            assertExists(approach, `Approach ${approachId} leads out of locale ${CROWDED}`)
            return approach.neighbour
        }
        const corps = (commanderId: string, count: number, facing?: number) =>
            Array.from({ length: count }, (_, index) => ({
                id: `${commanderId}-${index}`,
                side: Side.Allied,
                face: infantry(2),
                locale: CROWDED,
                facing,
                commanderId
            }))
        arrangeBattlefield(game, [
            ...corps('kienmayer', 4, facingAcross(HELD)),
            ...corps('langeron', 3)
        ])
        const sprites = layoutPieces(game.hydrated, { rotation: 0, offeredApproaches })
        const of = (commanderId: string) =>
            sprites.find((sprite) => sprite.group.commander?.id === commanderId)?.blocks ?? []
        return { fronting: of('kienmayer'), reserve: of('langeron') }
    }

    const onTargetBar = (approachId: number, blocks: BlockSprite[]) =>
        boxSamples(targetBarBox(approachId)).filter(coveredBy(blocks))

    it('front an offered approach from beyond its target bar', () => {
        expect(onTargetBar(HELD, crowded([]).fronting)).not.toEqual([])
        expect(onTargetBar(HELD, crowded([HELD]).fronting)).toEqual([])
    })

    it('stand in reserve off the target bar of an offered approach', () => {
        expect(onTargetBar(OPEN, crowded([]).reserve)).not.toEqual([])
        const { reserve } = crowded([OPEN])
        expect(onTargetBar(OPEN, reserve)).toEqual([])
        const { outline } = LOCALE_GEOMETRY[CROWDED]
        for (const block of reserve) {
            expect(insidePolygon(block.centre, outline)).toBe(true)
        }
    })
})
