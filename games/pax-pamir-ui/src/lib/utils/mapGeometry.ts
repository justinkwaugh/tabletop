import type { Point } from '@tabletop/common'
import { Connection, Region } from '@tabletop/pax-pamir'

// A road's space: its center, the direction pieces line up in and the angle they lie at.
export type RoadSpace = {
    center: Point
    length: number
    width: number
    // Degrees the space itself is turned by, and the cylinders in it.
    turn: number
    lie: number
}

export type MapLayout = {
    width: number
    height: number
    // The printed ring around a region, and how large pieces stand in it.
    radius: number
    halo: number
    piece: number
    armyY: number
    cubeY: number
    regions: Record<Region, Point>
    roads: Record<Connection, RoadSpace>
}

const space = (x: number, y: number, turn: number): RoadSpace => ({
    center: { x, y },
    length: 136,
    width: 50,
    turn,
    lie: turn
})

// The printed map, seen whole on a wide table.
export const WIDE_MAP: MapLayout = {
    width: 1350,
    height: 717,
    radius: 88,
    halo: 105,
    piece: 1.45,
    armyY: 24,
    cubeY: 57,
    regions: {
        [Region.Transcaspian]: { x: 353, y: 144 },
        [Region.Kabul]: { x: 770, y: 147 },
        [Region.Punjab]: { x: 1210, y: 146 },
        [Region.Persia]: { x: 141, y: 573 },
        [Region.Herat]: { x: 565, y: 573 },
        [Region.Kandahar]: { x: 985, y: 573 }
    },
    roads: {
        [Connection.TranscaspianKabul]: space(563, 133, -1),
        [Connection.KabulPunjab]: space(992, 142.5, 4),
        [Connection.TranscaspianPersia]: space(157, 318, -56),
        [Connection.TranscaspianHerat]: space(472, 347, 66),
        [Connection.KabulHerat]: space(741.5, 375, -64),
        [Connection.KabulKandahar]: space(965, 325.5, 64.4),
        [Connection.PunjabKandahar]: space(1152, 375, -61.3),
        [Connection.PersiaHerat]: space(349, 563, 10.5),
        [Connection.HeratKandahar]: space(775, 568.6, -8.7)
    }
}

const across = (x: number, y: number): RoadSpace => ({
    center: { x, y },
    length: 104,
    width: 48,
    turn: 0,
    lie: -90
})
const upright = (x: number, y: number): RoadSpace => ({
    center: { x, y },
    length: 104,
    width: 48,
    turn: 90,
    lie: 0
})
const slanted = (x: number, y: number): RoadSpace => ({
    center: { x, y },
    length: 118,
    width: 48,
    turn: -43,
    lie: -43
})

// The same map turned to stand on a phone, two regions wide.
export const TALL_MAP: MapLayout = {
    width: 600,
    height: 840,
    radius: 103,
    halo: 122,
    piece: 1.8,
    armyY: 25,
    cubeY: 65,
    regions: {
        [Region.Persia]: { x: 150, y: 140 },
        [Region.Transcaspian]: { x: 450, y: 140 },
        [Region.Herat]: { x: 150, y: 420 },
        [Region.Kabul]: { x: 450, y: 420 },
        [Region.Kandahar]: { x: 150, y: 700 },
        [Region.Punjab]: { x: 450, y: 700 }
    },
    roads: {
        [Connection.TranscaspianPersia]: upright(300, 140),
        [Connection.KabulHerat]: upright(300, 420),
        [Connection.PunjabKandahar]: upright(300, 700),
        [Connection.PersiaHerat]: across(150, 280),
        [Connection.TranscaspianKabul]: across(450, 280),
        [Connection.HeratKandahar]: across(150, 560),
        [Connection.KabulPunjab]: across(450, 560),
        [Connection.TranscaspianHerat]: slanted(300, 280),
        [Connection.KabulKandahar]: slanted(300, 560)
    }
}

const RADIANS = Math.PI / 180

export function turned({ center, turn }: RoadSpace, along: number): Point {
    return {
        x: center.x + along * Math.cos(turn * RADIANS),
        y: center.y + along * Math.sin(turn * RADIANS)
    }
}

// Where `count` pieces stand side by side around a middle, squeezed to fit a room.
export function spread(count: number, gap: number, room: number): number[] {
    const step = count < 2 ? 0 : Math.min(gap, (room - gap) / (count - 1))
    return Array.from({ length: count }, (_, index) => (index - (count - 1) / 2) * step)
}

// A finger's width on the map: 44 pixels where the tall one fills a phone.
export const TAP = 72

// The disc under a group that can be pressed, at the size pieces are drawn.
export const DISC = 15.5

// How far around a group of pieces a press still counts as one on it.
export type TapArea = { left: number; right: number; top: number; bottom: number }

// In a row the area ends halfway to the next group that can be pressed.
export function tapArea(at: number, row: readonly number[], top: number): TapArea {
    const gaps = (others: number[]) => Math.min(TAP, ...others) / 2
    return {
        left: gaps(row.filter((other) => other < at).map((other) => at - other)),
        right: gaps(row.filter((other) => other > at).map((other) => other - at)),
        top,
        bottom: TAP - top
    }
}

// A line from one region's ring to another's.
export function reach(layout: MapLayout, from: Region, to: Region, margin: number): [Point, Point] {
    const a = layout.regions[from]
    const b = layout.regions[to]
    const distance = Math.hypot(b.x - a.x, b.y - a.y)
    const step = {
        x: ((b.x - a.x) / distance) * (layout.radius + margin),
        y: ((b.y - a.y) / distance) * (layout.radius + margin)
    }
    return [
        { x: a.x + step.x, y: a.y + step.y },
        { x: b.x - step.x, y: b.y - step.y }
    ]
}
