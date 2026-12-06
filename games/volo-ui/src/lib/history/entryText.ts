import type { AxialCoordinates } from '@tabletop/common'
import { birdColor, type BirdColor } from '@tabletop/volo'
import type { PlayerEntry } from './historyEntries.js'

export type Segment =
    | { kind: 'text'; text: string }
    | { kind: 'bird'; color: BirdColor }
    | { kind: 'point'; coords: AxialCoordinates }
    | { kind: 'player'; playerId: string }

const text = (value: string): Segment => ({ kind: 'text', text: value })
const point = (coords: AxialCoordinates): Segment => ({ kind: 'point', coords })
const bird = (color: BirdColor): Segment => ({ kind: 'bird', color })

// A line of points by its two ends, or one point.
function points(line: readonly AxialCoordinates[]): Segment[] {
    const first = line[0]
    const last = line.at(-1)
    if (first === undefined || last === undefined) throw Error('A line has points')
    return line.length === 1 ? [point(first)] : [point(first), text('–'), point(last)]
}

// Spaces live inside text segments: Svelte trims whitespace at the edges of template blocks.
// The brief form keeps the action banner to one line; the history panel uses the full one.
export function entrySegments(entry: PlayerEntry, brief = false): Segment[] {
    const main = mainSegments(entry, brief)
    const passed =
        entry.passedPlayerId !== undefined && !brief
            ? [
                  text('; '),
                  { kind: 'player', playerId: entry.passedPlayerId } satisfies Segment,
                  text(' had to pass')
              ]
            : []
    return [...main, ...passed]
}

function mainSegments(entry: PlayerEntry, brief: boolean): Segment[] {
    switch (entry.kind) {
        case 'pass':
            return [text(' passed')]
        case 'keep':
            return cleared(entry.cleared, brief, true)
        case 'add':
            return [
                text(' added '),
                bird(birdColor(entry.birdId)),
                text(' at '),
                point(entry.coords),
                ...cleared(entry.cleared, brief, false)
            ]
        case 'fly': {
            const color = birdColor(entry.birdIds[0])
            const count = entry.birdIds.length
            return [
                text(' flew '),
                ...(count > 1 && !brief ? [text(`${count} `)] : []),
                bird(color),
                text(' '),
                ...points(entry.from),
                text(' to '),
                ...points(entry.to),
                ...cleared(entry.cleared, brief, false)
            ]
        }
    }
}

function cleared(
    birds: readonly { id: number }[] | undefined,
    brief: boolean,
    alone: boolean
): Segment[] {
    if (birds === undefined || birds.length === 0) return []
    const color = birdColor(birds[0].id)
    const count = birds.length
    const what = `${count} ${count === 1 ? 'bird' : 'birds'}`
    if (brief) return [text(alone ? ' cleared ' : ', clearing '), bird(color), text(` ${count}`)]
    return [
        text(alone ? ' cleared ' : ' and cleared '),
        text(`${what} `),
        bird(color),
        text(' from cut-off regions')
    ]
}
