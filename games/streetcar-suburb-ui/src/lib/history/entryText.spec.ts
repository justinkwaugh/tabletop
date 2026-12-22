import { describe, expect, it } from 'vitest'
import { HouseColor, TOWN } from '@tabletop/streetcar-suburb'
import { entrySegments, type Segment } from './entryText.js'
import type { Step } from './historyEntries.js'

const lineStep = (name: string): Step => ({ kind: 'line', edge: TOWN.edgeNamed(name) })
const houseStep: Step = {
    kind: 'house',
    cell: TOWN.cellNamed('C3'),
    color: HouseColor.Blue,
    built: [{ id: 0, cell: TOWN.cellNamed('C4'), color: HouseColor.Yellow, height: 2 }]
}

function read(segments: Segment[]): string {
    return segments
        .map((segment) => {
            switch (segment.kind) {
                case 'text':
                case 'place':
                    return segment.text
                case 'house':
                    return `[${segment.color} house]`
                case 'building':
                    return `[${segment.height} ${segment.color}]`
            }
        })
        .join('')
}

describe('entry text', () => {
    it('reads a turn in full for the history panel', () => {
        expect(read(entrySegments([lineStep('D4E'), lineStep('D4NE'), houseStep]))).toBe(
            ' laid lines on D4E and D4NE, then took the [blue house] blue house on C3; a building went up: 2 yellow cubes on C4'
        )
    })

    it('reads it briefly for the banner', () => {
        expect(read(entrySegments([houseStep, lineStep('D4E')], true))).toBe(
            ' took [blue house] C3 raising [2 yellow], laid D4E'
        )
    })

    it('reads a turn of lines alone', () => {
        expect(read(entrySegments([lineStep('A1E')]))).toBe(' laid a line on A1E')
    })
})
