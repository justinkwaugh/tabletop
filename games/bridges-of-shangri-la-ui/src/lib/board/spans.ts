import type { Point } from '@tabletop/common'

// The middle of the path at each side of a gap, level with the feet of its posts, in the order of
// the span's villages.
export type Span = { villages: readonly [number, number]; ends: readonly [Point, Point] }

export const Spans: readonly Span[] = [
    {
        villages: [0, 1],
        ends: [
            { x: 539, y: 142 },
            { x: 605, y: 137 }
        ]
    },
    {
        villages: [0, 3],
        ends: [
            { x: 241, y: 490 },
            { x: 289, y: 534 }
        ]
    },
    {
        villages: [0, 4],
        ends: [
            { x: 431, y: 368 },
            { x: 457, y: 434 }
        ]
    },
    {
        villages: [0, 6],
        ends: [
            { x: 112, y: 642 },
            { x: 121, y: 709 }
        ]
    },
    {
        villages: [1, 2],
        ends: [
            { x: 1144, y: 98 },
            { x: 1213, y: 96 }
        ]
    },
    {
        villages: [1, 5],
        ends: [
            { x: 1050, y: 343 },
            { x: 1007, y: 397 }
        ]
    },
    {
        villages: [2, 5],
        ends: [
            { x: 1315, y: 389 },
            { x: 1292, y: 454 }
        ]
    },
    {
        villages: [2, 9],
        ends: [
            { x: 1490, y: 400 },
            { x: 1491, y: 467 }
        ]
    },
    {
        villages: [3, 4],
        ends: [
            { x: 548, y: 701 },
            { x: 574, y: 639 }
        ]
    },
    {
        villages: [3, 6],
        ends: [
            { x: 280, y: 994 },
            { x: 256, y: 1061 }
        ]
    },
    {
        villages: [3, 10],
        ends: [
            { x: 429, y: 1075 },
            { x: 438, y: 1143 }
        ]
    },
    {
        villages: [4, 5],
        ends: [
            { x: 817, y: 495 },
            { x: 870, y: 544 }
        ]
    },
    {
        villages: [4, 7],
        ends: [
            { x: 717, y: 668 },
            { x: 721, y: 738 }
        ]
    },
    {
        villages: [5, 8],
        ends: [
            { x: 1076, y: 708 },
            { x: 1129, y: 752 }
        ]
    },
    {
        villages: [6, 10],
        ends: [
            { x: 326, y: 1475 },
            { x: 395, y: 1475 }
        ]
    },
    {
        villages: [7, 8],
        ends: [
            { x: 834, y: 892 },
            { x: 895, y: 871 }
        ]
    },
    {
        villages: [7, 10],
        ends: [
            { x: 530, y: 1146 },
            { x: 555, y: 1213 }
        ]
    },
    {
        villages: [7, 11],
        ends: [
            { x: 883, y: 1189 },
            { x: 916, y: 1252 }
        ]
    },
    {
        villages: [8, 9],
        ends: [
            { x: 1245, y: 822 },
            { x: 1266, y: 758 }
        ]
    },
    {
        villages: [8, 12],
        ends: [
            { x: 1165, y: 1098 },
            { x: 1194, y: 1161 }
        ]
    },
    {
        villages: [9, 12],
        ends: [
            { x: 1413, y: 945 },
            { x: 1456, y: 999 }
        ]
    },
    {
        villages: [10, 11],
        ends: [
            { x: 846, y: 1457 },
            { x: 915, y: 1457 }
        ]
    },
    {
        villages: [11, 12],
        ends: [
            { x: 1362, y: 1481 },
            { x: 1427, y: 1446 }
        ]
    }
]

export const BRIDGE_IMAGE_SIZE = 148

export function spanKey([a, b]: readonly [number, number]): string {
    return `${a}-${b}`
}

export function spanCenter({ ends: [a, b] }: Span): Point {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

// Radians clockwise from the board's x axis, as SVG rotates.
export function spanHeading({ ends: [a, b] }: Span): number {
    return Math.atan2(b.y - a.y, b.x - a.x)
}
