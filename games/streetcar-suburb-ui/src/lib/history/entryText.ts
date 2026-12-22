import { TOWN, type Building, type HouseColor } from '@tabletop/streetcar-suburb'
import { COLOR_NAMES } from '$lib/board/palette.js'
import type { Step } from './historyEntries.js'

export type Segment =
    | { kind: 'text'; text: string }
    | { kind: 'place'; text: string }
    | { kind: 'house'; color: HouseColor }
    | { kind: 'building'; color: HouseColor; height: number }

const text = (value: string): Segment => ({ kind: 'text', text: value })
const place = (value: string): Segment => ({ kind: 'place', text: value })

function joined(items: Segment[][], last = ' and '): Segment[] {
    return items.flatMap((item, index) => [
        ...(index === 0 ? [] : [text(index === items.length - 1 ? last : ', ')]),
        ...item
    ])
}

function builtSegments(built: Building[], brief: boolean): Segment[] {
    if (built.length === 0) return []
    if (brief) {
        return [
            text(' raising '),
            ...built.flatMap((building, index): Segment[] => [
                ...(index === 0 ? [] : [text(' ')]),
                { kind: 'building', color: building.color, height: building.height }
            ])
        ]
    }
    return [
        text(built.length === 1 ? '; a building went up: ' : '; buildings went up: '),
        ...joined(
            built.map((building) => [
                text(
                    `${building.height} ${COLOR_NAMES[building.color]} cube${building.height === 1 ? '' : 's'} on `
                ),
                place(TOWN.cellName(building.cell))
            ])
        )
    ]
}

// Spaces live inside text segments: Svelte trims whitespace at the edges of template blocks.
export function entrySegments(steps: readonly Step[], brief = false): Segment[] {
    const lines = steps.flatMap((step) => (step.kind === 'line' ? [step.edge] : []))
    const house = steps.find((step) => step.kind === 'house')
    const houseFirst = house !== undefined && steps[0] === house
    const lineSegments: Segment[] =
        lines.length === 0
            ? []
            : [
                  text(
                      brief ? ' laid ' : lines.length === 1 ? ' laid a line on ' : ' laid lines on '
                  ),
                  ...joined(lines.map((edge) => [place(TOWN.edgeName(edge))]))
              ]
    const houseSegments: Segment[] =
        house === undefined
            ? []
            : [
                  text(brief ? ' took ' : ' took the '),
                  { kind: 'house', color: house.color },
                  text(brief ? ' ' : ` ${COLOR_NAMES[house.color]} house on `),
                  place(TOWN.cellName(house.cell)),
                  ...builtSegments(house.built, brief)
              ]
    const first = houseFirst ? houseSegments : lineSegments
    const second = houseFirst ? lineSegments : houseSegments
    if (first.length === 0 || second.length === 0) return [...first, ...second]
    if (brief) return [...first, text(','), ...second]
    return [...first, text(houseFirst && house.built.length > 0 ? '. Then' : ', then'), ...second]
}
