import type { BoundingBox } from '@tabletop/common'
import {
    AlchemistCartSpaces,
    ChickenSpaces,
    Goods,
    GuildIds,
    GuildTrackSpaces,
    Inventions,
    MarketSpaces,
    ScrollSpaces,
    SealTotal,
    VesselTypes,
    type GuildId
} from '@tabletop/feudum'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { everyAssetSupplied } from '$lib/testing/fakeArt.js'
import {
    GuildBox,
    GuildSizes,
    InventionCell,
    PrintedColours,
    barnColumnBox,
    guildPrinted,
    guildSlot,
    knightRowBox,
    marketBinBox,
    rosaryBead,
    scrollBox,
    uprightTurn,
    vesselForSaleBox,
    westGuild
} from './boardGeometry.js'
import { guildPrint } from './guildPrint.js'
import { PrintedInventionCell, PrintedSizes } from './printedGuilds.js'
import { rankMarkerBox, rankReeveBox } from './rankMarkers.js'
import { waitingMarkerBox } from './waitingMarkers.js'

const folder = vi.hoisted(() => {
    const files: Record<string, string> = {}
    return { files }
})
vi.mock('$lib/art/suppliedFiles.js', () => ({
    get suppliedFiles() {
        return folder.files
    }
}))

beforeEach(() => {
    folder.files = {}
})

const square = ({ x, y }: { x: number; y: number }, size: number): BoundingBox => ({
    x: x - size / 2,
    y: y - size / 2,
    width: size,
    height: size
})

/** R-1.3 */
function heldSpaces(guild: GuildId): [string, BoundingBox][] {
    switch (guild) {
        case 'alchemist': {
            const good = guildPrinted(guild) ? PrintedSizes.cartGood : GuildSizes.good
            return [
                ...AlchemistCartSpaces.map(({ id }): [string, BoundingBox] => [
                    id,
                    square(guildSlot(id), good)
                ]),
                ...VesselTypes.map((vessel): [string, BoundingBox] => [
                    `vessel ${vessel}`,
                    vesselForSaleBox(vessel)
                ]),
                // R-4.6.5 An invention's recipe reads before it is made.
                ...Inventions.map(({ id }): [string, BoundingBox] => {
                    const cell = guildPrinted(guild) ? PrintedInventionCell : InventionCell
                    const { x, y } = guildSlot(id)
                    return [
                        id,
                        {
                            x: x - cell.width / 2,
                            y: y - cell.height / 2,
                            width: cell.width,
                            height: cell.height
                        }
                    ]
                })
            ]
        }
        case 'merchant': {
            return Goods.map((good) => [`bin ${good}`, marketBinBox(good)])
        }
        case 'farmer': {
            return [
                ...Goods.map((good): [string, BoundingBox] => [
                    `barn ${good}`,
                    barnColumnBox(good)
                ]),
                ...ChickenSpaces.map(({ id }): [string, BoundingBox] => [
                    id,
                    square(guildSlot(id), GuildSizes.bead)
                ])
            ]
        }
        case 'knight': {
            return PrintedColours.map((colour) => [`row ${colour}`, knightRowBox(colour)])
        }
        case 'noble': {
            return ScrollSpaces.map(({ id }) => [id, scrollBox(id)])
        }
        case 'monk': {
            return Array.from({ length: SealTotal }, (_, index): [string, BoundingBox] => [
                `bead ${index}`,
                square(rosaryBead(index), GuildSizes.bead)
            ])
        }
    }
}

function overlaps(a: BoundingBox, b: BoundingBox): boolean {
    return (
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
    )
}

const Ranks = (guild: GuildId) => GuildTrackSpaces.filter((space) => space.guild === guild)

function markerClashes(guild: GuildId): string[] {
    const spaces = heldSpaces(guild)
    return Ranks(guild).flatMap(({ id, rank }) =>
        spaces
            .filter(
                ([name, space]) =>
                    !name.includes('.invention.') && overlaps(rankMarkerBox(id), space)
            )
            .map(([name]) => `${guild} ${rank} marker over ${name}`)
    )
}

/** R-1.3 Measured on the print: along its track, and across it. */
const PrintedSlot = { along: 35, across: 30.5 } as const

const runsDown = (guild: GuildId) => {
    const [one, other] = Ranks(guild).map(({ id }) => guildSlot(id))
    return Math.abs(one.y - other.y) > Math.abs(one.x - other.x)
}

const Views = (guild: GuildId) => [0, -uprightTurn(guild)]

/** The board turned by `turn` (a quarter either way). */
const turned = ({ x, y }: { x: number; y: number }, turn: number) =>
    turn === 90 ? { x: -y, y: x } : { x: y, y: -x }

function pieceClashes(guild: GuildId, view: number): string[] {
    const pieces = Ranks(guild).flatMap(({ id, rank }) => [
        { rank, part: 'marker', box: rankMarkerBox(id) },
        { rank, part: 'reeve', box: rankReeveBox(id, view) }
    ])
    return pieces.flatMap((one, index) =>
        pieces
            .slice(index + 1)
            .filter((other) => other.rank !== one.rank && overlaps(one.box, other.box))
            .map((other) => `${guild}: ${one.rank} ${one.part} over ${other.rank} ${other.part}`)
    )
}

function reeveClashes(guild: GuildId, view: number): string[] {
    const { functions } = guildPrint(guild)
    const covered: [string, BoundingBox][] = [
        ...heldSpaces(guild),
        ['medallion', functions.medallion],
        ['pull strip', functions.pull],
        ['push strip', functions.push]
    ]
    return Ranks(guild).flatMap(({ id, rank }) =>
        covered
            .filter(([, box]) => overlaps(rankReeveBox(id, view), box))
            .map(([name]) => `${guild} ${rank} reeve (view ${view}) over ${name}`)
    )
}

const Looks = [
    ['drawn', () => ({})],
    ['printed', everyAssetSupplied]
] as const

describe.each(Looks)(
    'Contract, The table: the ranks held on the %s boards (R-4.5.3)',
    (look, files) => {
        beforeEach(() => {
            folder.files = files()
        })

        it("stands each rank's marker on the middle of its own space", () => {
            expect(GuildIds.every((guild) => guildPrinted(guild) === (look === 'printed'))).toBe(
                true
            )
            for (const { id } of GuildTrackSpaces) {
                const { x, y, width, height } = rankMarkerBox(id)
                const slot = guildSlot(id)
                expect(x + width / 2, id).toBeCloseTo(slot.x)
                expect(y + height / 2, id).toBeCloseTo(slot.y)
            }
        })

        it('covers no space that holds pieces, no other marker and no other rank’s reeve', () => {
            expect(GuildIds.flatMap(markerClashes)).toEqual([])
            expect(
                GuildIds.flatMap((guild) =>
                    Views(guild).flatMap((view) => pieceClashes(guild, view))
                )
            ).toEqual([])
        })

        it('R-4.7 a reeve covers no space that holds pieces and none of the functions its board prints', () => {
            expect(
                GuildIds.flatMap((guild) =>
                    Views(guild).flatMap((view) => reeveClashes(guild, view))
                )
            ).toEqual([])
        })

        it('R-4.7 a reeve stands on its marker: on the table on its upper corner toward the board’s outer edge, read upright on its upper right', () => {
            for (const { id, guild } of GuildTrackSpaces) {
                const marker = rankMarkerBox(id)
                const offOf = (view: number) => {
                    const reeve = rankReeveBox(id, view)
                    expect(overlaps(marker, reeve), `${id} (view ${view})`).toBe(true)
                    return {
                        x: reeve.x + reeve.width / 2 - guildSlot(id).x,
                        y: reeve.y + reeve.height / 2 - guildSlot(id).y
                    }
                }
                const table = offOf(0)
                expect(table.y, id).toBeLessThan(0)
                expect(westGuild(guild) ? table.x : -table.x, id).toBeLessThan(0)
                const read = turned(offOf(-uprightTurn(guild)), uprightTurn(guild))
                expect(read.x, `${id} read`).toBeGreaterThan(0)
                expect(read.y, `${id} read`).toBeLessThan(0)
            }
        })
    }
)

describe('Contract, The table: a held rank leaves the next printed space to read (R-1.3)', () => {
    it("no marker or reeve reaches the next rank's printed hexagon", () => {
        folder.files = everyAssetSupplied()
        for (const guild of GuildIds) {
            expect(runsDown(guild)).toBe(true)
            for (const { id } of Ranks(guild)) {
                for (const other of Ranks(guild).filter((each) => each.id !== id)) {
                    const { x, y } = guildSlot(other.id)
                    const printed = {
                        x: x - PrintedSlot.across / 2,
                        y: y - PrintedSlot.along / 2,
                        width: PrintedSlot.across,
                        height: PrintedSlot.along
                    }
                    expect(overlaps(rankMarkerBox(id), printed), `${id} over ${other.id}`).toBe(
                        false
                    )
                    for (const view of Views(guild)) {
                        expect(
                            overlaps(rankReeveBox(id, view), printed),
                            `${id} (view ${view}) over ${other.id}`
                        ).toBe(false)
                    }
                }
            }
        }
    })
})

describe('Contract, Guild standings: the seats that wait beside a track', () => {
    /** R-1.2.3 */
    const Seats = [0, 1, 2, 3, 4]

    const onBoard = ({ x, y, width, height }: BoundingBox) =>
        x >= 0 && y >= 0 && x + width <= GuildBox.width && y + height <= GuildBox.height

    /** A bin's own box, which a pick rings, reaches under its lowest space; its goods don't. */
    const marketSpaces = () =>
        MarketSpaces.map(({ id }): [string, BoundingBox] => [
            id,
            square(guildSlot(id), GuildSizes.good)
        ])

    function kept(guild: GuildId): [string, BoundingBox][] {
        const { functions } = guildPrint(guild)
        return [
            ...Ranks(guild).flatMap(({ id, rank }): [string, BoundingBox][] => [
                [rank, rankMarkerBox(id)],
                [`${rank}'s reeve`, rankReeveBox(id)]
            ]),
            ...(guild === 'merchant' ? marketSpaces() : heldSpaces(guild)),
            ...(guildPrinted(guild)
                ? Object.entries(functions).map(([fn, box]): [string, BoundingBox] => [fn, box])
                : [])
        ]
    }

    describe.each([
        ['printed', everyAssetSupplied()],
        ['drawn', {}]
    ])('a %s board', (_, files) => {
        it.each(GuildIds)('%s: each stands on it, clear of all it holds', (guild) => {
            folder.files = files
            const boxes = Seats.map((seat) => waitingMarkerBox(guild, seat))
            expect(boxes.filter((box) => !onBoard(box))).toEqual([])
            const over = boxes.flatMap((box, seat) => [
                ...kept(guild)
                    .filter(([, other]) => overlaps(box, other))
                    .map(([name]) => `seat ${seat} over ${name}`),
                ...boxes
                    .slice(seat + 1)
                    .filter((other) => overlaps(box, other))
                    .map(() => `seat ${seat} over another`)
            ])
            expect(over).toEqual([])
        })
    })
})
