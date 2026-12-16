import type { Point } from '@tabletop/common'
import { Discipline } from '@tabletop/bridges-of-shangri-la'
import { spanKey, Spans, type Span } from './spans.js'

export const BOARD_SIZE = 1600
export const VILLAGE_RADIUS = 104

export const TOKEN_RADIUS = 28
export const TOKEN_HEIGHT = 9
// A student stands higher than its master's face, so a strip of that face shows under it.
export const STUDENT_RISE = 14
export const SLOT_RADIUS = 30

// A token's foot sits below its slot's centre, so a master's face covers the printed icon.
const FOOT_DROP = 4

const VillageCenters: readonly Point[] = [
    { x: 224, y: 227 },
    { x: 936, y: 199 },
    { x: 1406, y: 174 },
    { x: 345, y: 754 },
    { x: 628, y: 424 },
    { x: 1078, y: 551 },
    { x: 205, y: 1292 },
    { x: 683, y: 986 },
    { x: 1088, y: 918 },
    { x: 1430, y: 743 },
    { x: 648, y: 1427 },
    { x: 1122, y: 1402 },
    { x: 1418, y: 1205 }
]

export const VILLAGES = VillageCenters.length

const SlotOffsets: Record<Discipline, Point> = {
    [Discipline.Book]: { x: -30, y: -54 },
    [Discipline.Mask]: { x: 30, y: -54 },
    [Discipline.Claw]: { x: -62, y: 0 },
    [Discipline.Eye]: { x: 0, y: 0 },
    [Discipline.Mushroom]: { x: 62, y: 0 },
    [Discipline.Candle]: { x: -31, y: 54 },
    [Discipline.Moon]: { x: 31, y: 54 }
}

// Back to front, as the tokens stand on the board.
export const DisciplinesByDepth: readonly Discipline[] = [
    Discipline.Book,
    Discipline.Mask,
    Discipline.Claw,
    Discipline.Eye,
    Discipline.Mushroom,
    Discipline.Candle,
    Discipline.Moon
]

// The lower right corner of the tag, which grows away from the village.
const STRENGTH_TAG_OFFSET: Point = { x: -72, y: -36 }

export const PEACE_MARKER = { width: 132, height: 139 }
const PEACE_FOOT_OFFSET = -62

export function villageCenter(village: number): Point {
    return VillageCenters[village]
}

export function slotCenter(village: number, discipline: Discipline): Point {
    const center = VillageCenters[village]
    const offset = SlotOffsets[discipline]
    return { x: center.x + offset.x, y: center.y + offset.y }
}

export type Rank = 'master' | 'student'

export type TokenShape = Rank | 'stack'

export function tokenFoot(village: number, discipline: Discipline, rank: Rank): Point {
    const slot = slotCenter(village, discipline)
    const rise = rank === 'student' ? STUDENT_RISE : 0
    return { x: slot.x, y: slot.y + FOOT_DROP - rise }
}

export function strengthTagCorner(village: number): Point {
    const center = VillageCenters[village]
    return { x: center.x + STRENGTH_TAG_OFFSET.x, y: center.y + STRENGTH_TAG_OFFSET.y }
}

export function peaceMarkerFoot(village: number): Point {
    const center = VillageCenters[village]
    return { x: center.x, y: Math.max(center.y + PEACE_FOOT_OFFSET, PEACE_MARKER.height + 2) }
}

const spansByKey = new Map(Spans.map((span) => [spanKey(span.villages), span]))

export function spanBetween(a: number, b: number): Span {
    const span = spansByKey.get(spanKey(a < b ? [a, b] : [b, a]))
    if (!span) {
        throw new Error(`No path joins villages ${a} and ${b}`)
    }
    return span
}
