import { sum } from '@tabletop/feudum'
import { signedPoints } from './dawnScores.js'
import type { DawnTableView } from './dawnTally.svelte.js'
import type { EndRunMoment } from './endRun.svelte.js'
import {
    partsOf,
    type GameEndPart,
    type GameEndRow,
    type GameEndTie,
    type GameEndView
} from './gameEnd.js'
import type { PhoneHold } from './phoneLayout.svelte.js'
import {
    ScoreTableBorder,
    type ScoreCell,
    type ScoreTableRow,
    type ScoreTableSize
} from './scoreTable.js'

/** R-6.2 In the order they are scored. */
export const EndColumns = [
    { id: 'before-dawn', name: 'Dawns I to IV' },
    { id: 'dawn', name: 'Dawn V' },
    { id: 'voyage', name: 'Voyage' },
    { id: 'empire', name: 'Large empire' },
    { id: 'shillings', name: 'Shillings' },
    { id: 'charters', name: 'Charters' }
] as const
export type EndColumn = (typeof EndColumns)[number]['id']
export type PressedColumn = Exclude<EndColumn, 'before-dawn'> | 'tie'

const pointsOf = (vp: number, adds: boolean) => (adds || vp < 0 ? signedPoints(vp) : `${vp}`)

/** A source no record tells of is a dash. */
function cellOf(part: GameEndPart | undefined, adds: boolean): ScoreCell {
    if (part === undefined) {
        return { shown: '–', said: 'not recorded', look: 'none' }
    }
    const { vp, label } = part
    const points = vp === 0 ? '0' : pointsOf(vp, adds)
    const said = label === undefined ? points : `${points}, ${label}`
    return {
        shown: vp === 0 ? '·' : points,
        ...(vp === 0 || label !== undefined ? { said } : {}),
        ...(vp === 0 ? { look: 'none' } : vp < 0 ? { look: 'lost' } : {})
    }
}

export interface EndTableView {
    readonly rows: readonly ScoreTableRow<EndColumn>[]
    readonly now?: EndColumn | 'tie'
    readonly toCome: readonly EndColumn[]
    /** R-6.3 */
    readonly tie?: string
}

/** R-6.2 With no shillings told, what it is paid alone. */
export interface EndPurse {
    readonly playerId: string
    readonly held?: number
    readonly vp: number
}

const Waits: ScoreCell = { shown: '' }
const columnIds = EndColumns.map(({ id }) => id)

function cellsOf(row: GameEndRow): Record<EndColumn, ScoreCell> {
    const [before, dawn, voyage, empire, shillings, charters] = partsOf(row)
    return {
        'before-dawn': cellOf(before, false),
        dawn: cellOf(dawn, true),
        voyage: cellOf(voyage, true),
        empire: cellOf(empire, true),
        shillings: cellOf(shillings, true),
        charters: cellOf(charters, true)
    }
}

const barrelOf = ({ barrel, winner }: GameEndRow) =>
    barrel === undefined ? {} : { barrel, level: true, fullest: winner }

/** R-6.3 */
export function wholeEndTable(
    { rows, tieBreak }: GameEndView,
    pressed?: PressedColumn
): EndTableView {
    return {
        rows: rows.map((row) => ({
            playerId: row.playerId,
            cells: cellsOf(row),
            total: { shown: pointsOf(row.score, false) },
            standing: { place: row.place, won: row.winner },
            ...barrelOf(row)
        })),
        ...(pressed ? { now: pressed } : {}),
        toCome: [],
        ...(tieBreak ? { tie: tieWords(tieBreak) } : {})
    }
}

/** R-6.1 */
export function dawnEndTable(
    before: Readonly<Record<string, number>>,
    { rows, now }: DawnTableView
): EndTableView {
    const isAllCounted = rows.every(({ points }) => points.every((vp) => vp !== undefined))
    const begun =
        now !== undefined || rows.some(({ points }) => points.some((vp) => vp !== undefined))
    return {
        rows: rows.map(({ playerId, points, total }) => {
            const had = before[playerId] ?? 0
            const counted = points.filter((vp) => vp !== undefined)
            const shows = isAllCounted || counted.some((vp) => vp !== 0)
            return {
                playerId,
                cells: {
                    'before-dawn': cellOf({ vp: had }, false),
                    dawn: shows ? cellOf({ vp: sum(counted) }, true) : Waits,
                    voyage: Waits,
                    empire: Waits,
                    shillings: Waits,
                    charters: Waits
                },
                total: { shown: pointsOf(had + total, false) }
            }
        }),
        now: begun ? 'dawn' : 'before-dawn',
        toCome: columnIds.slice(begun ? 2 : 1)
    }
}

/** R-6.2 */
export function runEndTable(
    { rows, tieBreak }: GameEndView,
    turns: readonly string[],
    { now, paid, scores }: EndRunMoment
): EndTableView {
    const shown: readonly EndColumn[] = ['before-dawn', 'dawn', ...paid]
    const ties = now === 'tie'
    return {
        rows: turns.flatMap((playerId) => {
            const row = rows.find((one) => one.playerId === playerId)
            if (!row) {
                return []
            }
            const cells = cellsOf(row)
            for (const id of columnIds) {
                if (!shown.includes(id)) {
                    cells[id] = Waits
                }
            }
            const total = { shown: pointsOf(scores[playerId] ?? row.score, false) }
            return [{ playerId, cells, total, ...(ties ? barrelOf(row) : {}) }]
        }),
        ...(ties ? {} : { now }),
        toCome: columnIds.filter((id) => id !== now && !shown.includes(id)),
        ...(ties && tieBreak ? { tie: tieWords(tieBreak) } : {})
    }
}

/** R-6.3 */
export function tieWords({ broken, shared }: GameEndTie): string {
    const words = broken ? 'Tie broken by barrel sulfur' : 'Tie'
    return shared ? `${words} · shared win` : words
}

export interface EndTableRoom {
    readonly hold?: PhoneHold
    /** In px. */
    readonly width: number
    readonly rows: number
    /** R-6.3 */
    readonly tied: boolean
}

const Many = 5

function deskSize({ rows }: EndTableRoom): ScoreTableSize {
    const many = rows >= Many
    return {
        row: many ? 22 : 24,
        head: many ? 27 : 30,
        column: 62,
        total: 60,
        tail: 52,
        type: 16,
        totalType: 18,
        mark: 26,
        dot: 13,
        block: many ? 2.5 : 5,
        inline: 12,
        margin: 4,
        atHead: true,
        place: { width: 27, laurel: many ? 21 : 26 },
        gaps: { mark: 6, name: 8 },
        seat: { least: 0, most: 212 }
    }
}

function uprightSize({ rows, tied }: EndTableRoom): ScoreTableSize {
    return {
        row: rows >= Many ? 23 : 25,
        column: tied ? 28 : 33,
        total: tied ? 30 : 36,
        tail: 31,
        type: tied ? 12.5 : 13,
        totalType: tied ? 14 : 14.5,
        mark: 20,
        dot: 11,
        block: 3.5,
        inline: 5,
        margin: 6,
        place: { width: 20, laurel: 21 },
        gaps: { mark: 4, name: 3 },
        seat: { least: tied ? 79 : 89, most: tied ? 79 : 89 }
    }
}

function sidewaysSize({ tied }: EndTableRoom): ScoreTableSize {
    return {
        row: 14.5,
        head: 19,
        column: tied ? 40 : 44,
        total: tied ? 36 : 40,
        tail: 36,
        type: 12,
        totalType: 13.5,
        mark: 17,
        dot: 10,
        block: 1.5,
        inline: 8,
        margin: 2,
        place: { width: 20, laurel: 17 },
        gaps: { mark: 4, name: 3 },
        seat: { least: 93, most: 93 }
    }
}

const besides = ({ inline, gaps, total, tail = 0 }: ScoreTableSize, tied: boolean) =>
    2 * (inline + ScoreTableBorder) + gaps.name + total + (tied ? tail : 0)

/** On the smallest phone held sideways the sides and the columns give way, and no number does. */
const Tight = { inline: 4, total: 32, tail: 28, seat: 76 } as const

const leftOf = (size: ScoreTableSize, { width, tied }: EndTableRoom) =>
    Math.floor(width - besides(size, tied) - EndColumns.length * size.column)

/**
 * A tablet held upright has a desk's place for it, and the type of a phone where a desk's would cut
 * a name.
 */
function apartSize(room: EndTableRoom): ScoreTableSize {
    const desk = deskSize(room)
    if (leftOf(desk, room) >= Tight.seat) {
        return desk
    }
    const { margin, atHead } = desk
    const upright = uprightSize(room)
    const least = upright.seat?.least ?? 0
    return { ...upright, margin, atHead, seat: { least, most: desk.seat?.most ?? least } }
}

export function endTableSize(room: EndTableRoom): ScoreTableSize {
    const { hold, width, tied } = room
    const size =
        hold === 'upright'
            ? uprightSize(room)
            : hold === 'sideways'
              ? sidewaysSize(room)
              : apartSize(room)
    const seat = size.seat ?? { least: 0, most: 0 }
    const left = leftOf(size, room)
    if (left >= Tight.seat) {
        return {
            ...size,
            seat: { least: Math.min(seat.least, left), most: Math.min(seat.most, left) }
        }
    }
    const { seat: least, ...tight } = Tight
    const drawn = { ...size, ...tight }
    const column = Math.floor((width - besides(drawn, tied) - least) / EndColumns.length)
    return { ...drawn, column: Math.min(size.column, column), seat: { least, most: least } }
}
