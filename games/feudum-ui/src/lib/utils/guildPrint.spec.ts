import type { BoundingBox } from '@tabletop/common'
import { GuildIds, type GuildId } from '@tabletop/feudum'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { everyAssetSupplied } from '$lib/testing/fakeArt.js'
import { GuildBox, guildPrinted } from './boardGeometry.js'
import { GuildTrackSpaces, MarketSpaces } from '@tabletop/feudum'
import { guildPrint, tradeSpotBox, wineChipBoxes } from './guildPrint.js'
import { rankMarkerBox } from './rankMarkers.js'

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

function overlaps(a: BoundingBox, b: BoundingBox): boolean {
    return (
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
    )
}

function inside({ x, y, width, height }: BoundingBox): boolean {
    return x >= 0 && y >= 0 && x + width <= GuildBox.width && y + height <= GuildBox.height
}

function boxesOf(guild: GuildId): [string, BoundingBox][] {
    const { functions, pieces } = guildPrint(guild)
    return [
        ['medallion', functions.medallion],
        ['pull', functions.pull],
        ['push', functions.push],
        ...pieces
    ]
}

function outside(guild: GuildId): string[] {
    return boxesOf(guild)
        .filter(([, box]) => !inside(box))
        .map(([name]) => `${guild} ${name}`)
}

function clashes(guild: GuildId): string[] {
    const boxes = boxesOf(guild)
    return boxes.flatMap(([name, box], index) =>
        boxes
            .slice(index + 1)
            .filter(([, other]) => overlaps(box, other))
            .map(([other]) => `${guild}: ${name} over ${other}`)
    )
}

describe('R-1.3, R-3.16.1 The guild print: each board: its medallion, strips and trade pieces', () => {
    it('on the printed boards each box lies inside its board and no two pressable boxes overlap', () => {
        folder.files = everyAssetSupplied()
        expect(GuildIds.every(guildPrinted)).toBe(true)
        expect(GuildIds.flatMap(outside)).toEqual([])
        expect(GuildIds.flatMap(clashes)).toEqual([])
    })

    it('on the drawn boards each box lies inside its board and no two pressable boxes overlap', () => {
        expect(GuildIds.some(guildPrinted)).toBe(false)
        expect(GuildIds.flatMap(outside)).toEqual([])
        expect(GuildIds.flatMap(clashes)).toEqual([])
    })

    it('R-4.6.3 the five market bins, the vessels for sale and the six scroll seals', () => {
        folder.files = everyAssetSupplied()
        expect([...guildPrint('merchant').pieces.keys()]).toEqual([
            'bin:saltpeter',
            'bin:sulfur',
            'bin:iron',
            'bin:wood',
            'bin:food'
        ])
        expect([...guildPrint('alchemist').pieces.keys()]).toHaveLength(3)
        expect([...guildPrint('noble').pieces.keys()]).toHaveLength(6)
        for (const guild of ['farmer', 'knight', 'monk'] as const) {
            expect(guildPrint(guild).pieces.size).toBe(0)
        }
    })

    it('a West board prints its strips down its left edge and its medallion at its right; an East board the other way', () => {
        folder.files = everyAssetSupplied()
        for (const guild of GuildIds) {
            const { medallion, pull, push } = guildPrint(guild).functions
            const west = ['alchemist', 'merchant', 'farmer'].includes(guild)
            const middle = (box: BoundingBox) => box.x + box.width / 2
            const half = GuildBox.width / 2
            expect([middle(pull) < half, middle(push) < half, middle(medallion) < half]).toEqual(
                west ? [true, true, false] : [false, false, true]
            )
            // R-1.2.3 Each pulls from the guild before it and pushes to the one after.
            expect(push.y < pull.y).toBe(west)
        }
    })

    it('R-4.6.3 each market space has its own press, inside the board, none over another', () => {
        for (const files of [{}, everyAssetSupplied()]) {
            folder.files = files
            const spots = MarketSpaces.map(({ id }): [string, BoundingBox] => [
                id,
                tradeSpotBox('merchant', `good:${id}`)
            ])
            expect(spots.filter(([, box]) => !inside(box)).map(([id]) => id)).toEqual([])
            const over = spots.flatMap(([id, box], index) =>
                spots
                    .slice(index + 1)
                    .filter(([, other]) => overlaps(box, other))
                    .map(([other]) => `${id} over ${other}`)
            )
            expect(over).toEqual([])
        }
    })

    it('R-4.10.2 on the print the Wine chips of three sulfurs chips stand inside the board, clear of each other, the market, the functions and the markers', () => {
        folder.files = everyAssetSupplied()
        const chips = [0, 1, 2].flatMap((index) =>
            wineChipBoxes(index, 'guild.merchant.space.sulfur-4').map(
                (box, side): [string, BoundingBox] => [
                    `sulfur ${index + 1} ${side === 0 ? 'barrel' : 'supply'}`,
                    box
                ]
            )
        )
        const { functions, pieces } = guildPrint('merchant')
        const fixed: [string, BoundingBox][] = [
            ...pieces,
            ['medallion', functions.medallion],
            ['pull', functions.pull],
            ['push', functions.push],
            ...GuildTrackSpaces.filter(({ guild }) => guild === 'merchant').map(
                ({ id }): [string, BoundingBox] => [id, rankMarkerBox(id)]
            )
        ]
        expect(chips.filter(([, box]) => !inside(box)).map(([name]) => name)).toEqual([])
        const over = chips.flatMap(([name, box], index) =>
            [...chips.slice(index + 1), ...fixed]
                .filter(([, other]) => overlaps(box, other))
                .map(([other]) => `${name} over ${other}`)
        )
        expect(over).toEqual([])
    })

    it('R-4.10.2 drawn, the Wine chips of a sulfur stand over its own cell, inside the board, clear of every other press', () => {
        const sulfurs = MarketSpaces.filter(({ good }) => good === 'sulfur')
        const over = sulfurs.flatMap(({ id }) => {
            const chips = wineChipBoxes(0, id)
            const others = MarketSpaces.filter((space) => space.id !== id).map(
                (space): [string, BoundingBox] => [
                    space.id,
                    tradeSpotBox('merchant', `good:${space.id}`)
                ]
            )
            return [
                ...chips.filter((box) => !inside(box)).map(() => `${id} outside`),
                ...(overlaps(chips[0], chips[1]) ? [`${id} chips meet`] : []),
                ...chips.flatMap((box) =>
                    others
                        .filter(([, other]) => overlaps(box, other))
                        .map(([other]) => `${id} over ${other}`)
                )
            ]
        })
        expect(over).toEqual([])
    })
})
