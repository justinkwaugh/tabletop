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
// The brief form keeps the action banner to one line; the history panel uses the full one, which
// also names the region kept, as the cleared birds are gone from the board by then.
export function entrySegments(entry: PlayerEntry, brief = false): Segment[] {
    const passed =
        entry.passedPlayerId !== undefined && !brief
            ? [
                  text('; '),
                  { kind: 'player', playerId: entry.passedPlayerId } satisfies Segment,
                  text(' had to pass')
              ]
            : []
    return [...mainSegments(entry, brief), ...passed]
}

function mainSegments(entry: PlayerEntry, brief: boolean): Segment[] {
    switch (entry.kind) {
        case 'pass':
            return [text(' passed')]
        case 'keep':
            return brief
                ? [text(` cleared ${entry.cleared.length} `), bird(birdColor(entry.cleared[0].id))]
                : [text(' kept the region with '), point(entry.kept), ...clearing(entry.cleared)]
        case 'add':
            return [
                text(' added '),
                bird(birdColor(entry.birdId)),
                text(' at '),
                point(entry.coords),
                ...kept(entry.kept, brief),
                ...clearing(entry.cleared)
            ]
        case 'fly': {
            const count = entry.birdIds.length
            return [
                text(' flew '),
                ...(count > 1 && !brief ? [text(`${count} `)] : []),
                bird(birdColor(entry.birdIds[0])),
                text(' '),
                ...points(entry.from),
                text(' to '),
                ...points(entry.to),
                ...kept(entry.kept, brief),
                ...clearing(entry.cleared)
            ]
        }
    }
}

function kept(coords: AxialCoordinates | undefined, brief: boolean): Segment[] {
    return coords === undefined || brief ? [] : [text(' and kept the region with '), point(coords)]
}

function clearing(birds: readonly { id: number }[] | undefined): Segment[] {
    if (birds === undefined || birds.length === 0) return []
    return [text(`, clearing ${birds.length} `), bird(birdColor(birds[0].id))]
}
