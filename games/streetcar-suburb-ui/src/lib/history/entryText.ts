import { TOWN, type Building, type HouseColor } from '@tabletop/streetcar-suburb'
import type { Step } from './historyEntries.js'

// A turn told with the game's own pieces: `lane` is a stretch of the player's line, a house or a
// building its picture, each before where it lies.
export type Segment =
    | { kind: 'text'; text: string }
    | { kind: 'place'; text: string }
    | { kind: 'lane' }
    | { kind: 'house'; color: HouseColor }
    | { kind: 'building'; color: HouseColor; height: number }

const text = (value: string): Segment => ({ kind: 'text', text: value })
const place = (value: string): Segment => ({ kind: 'place', text: value })

function joined(items: Segment[][]): Segment[] {
    return items.flatMap((item, index) => [
        ...(index === 0 ? [] : [text(index === items.length - 1 ? ' and ' : ', ')]),
        ...item
    ])
}

function raised(built: Building[], brief: boolean): Segment[] {
    if (built.length === 0) return []
    const pictures = built.map((building): Segment[] => [
        { kind: 'building', color: building.color, height: building.height },
        ...(brief ? [] : [text('\u00a0'), place(TOWN.cellName(building.cell))])
    ])
    return [text(' and raised '), ...joined(pictures)]
}

// Spaces live inside text segments: Svelte trims whitespace at the edges of template blocks. A
// picture stays on the line with where it lies.
// `brief` leaves out where the buildings stand, for the banner over the board.
export function entrySegments(steps: readonly Step[], brief = false): Segment[] {
    const lines = steps.flatMap((step) => (step.kind === 'line' ? [step.edge] : []))
    const house = steps.find((step) => step.kind === 'house')
    const houseFirst = house !== undefined && steps[0] === house
    const laid: Segment[] =
        lines.length === 0
            ? []
            : [
                  text(' laid '),
                  { kind: 'lane' },
                  text('\u00a0'),
                  ...joined(lines.map((edge) => [place(TOWN.edgeName(edge))]))
              ]
    const took: Segment[] =
        house === undefined
            ? []
            : [
                  text(' took '),
                  { kind: 'house', color: house.color },
                  text('\u00a0'),
                  place(TOWN.cellName(house.cell)),
                  ...raised(house.built, brief)
              ]
    const [first, second] = houseFirst ? [took, laid] : [laid, took]
    if (first.length === 0 || second.length === 0) return [...first, ...second]
    return [...first, text(', then'), ...second]
}
