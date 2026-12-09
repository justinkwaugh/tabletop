import { describe, expect, it } from 'vitest'
import {
    workspaceLayout,
    type SplitAxis,
    type WorkspaceNode,
    type WorkspacePane
} from './tabWorkspace.js'
import {
    snapToLevel,
    turnCrossing,
    workspaceCrossings,
    type WorkspaceMeasure
} from './workspaceCrossings.js'

const size = { width: 1000, height: 800 }
function measureWith(stripHeights: Record<string, number> = {}): WorkspaceMeasure {
    return { size, stripHeight: (pane) => stripHeights[pane.id] ?? 60, smallestPane: 100 }
}
const measure = measureWith()
let splitCount = 0
function pane(id: string): WorkspacePane {
    return { kind: 'pane', id, tabs: [id], active: id }
}
function strip(id: string): WorkspacePane {
    return { ...pane(id), strip: true }
}
function split(axis: SplitAxis, ratio: number, first: WorkspaceNode, second: WorkspaceNode) {
    return { kind: 'split' as const, id: `split-${++splitCount}`, axis, ratio, first, second }
}
const cols = (ratio: number, first: WorkspaceNode, second: WorkspaceNode) =>
    split('vertical', ratio, first, second)
const rows = (ratio: number, first: WorkspaceNode, second: WorkspaceNode) =>
    split('horizontal', ratio, first, second)

function shape(node: WorkspaceNode): string {
    if (node.kind === 'pane') return node.id
    return `${node.axis === 'vertical' ? 'cols' : 'rows'}(${shape(node.first)}, ${shape(node.second)})`
}
function paneBoxes(root: WorkspaceNode, using = measure) {
    const round = (value: number) => Math.round(value * 1000) / 1000
    return Object.fromEntries(
        workspaceLayout(root, using.stripHeight).panes.map((item) => [
            item.pane.id,
            [
                round((item.x * size.width) / 100),
                round((item.y * size.height) / 100 + item.yPx),
                round((item.width * size.width) / 100),
                round((item.height * size.height) / 100 + item.heightPx)
            ]
        ])
    )
}
function turnOnly(root: WorkspaceNode) {
    const { turnable } = workspaceCrossings(root, measure)
    expect(turnable).toHaveLength(1)
    return turnCrossing(root, turnable[0], measure)
}
function rightColumnWithStrips() {
    return rows(50, strip('Players'), rows(50, strip('Order'), pane('Board')))
}

describe('workspaceCrossings', () => {
    it('runs a level line straight through a crossing and back, leaving every pane in place', () => {
        const root = cols(25, rows(30, pane('A'), pane('B')), rows(30, pane('C'), pane('D')))
        const { turnable, blocked } = workspaceCrossings(root, measure)
        expect(blocked).toEqual([])
        expect(turnable).toHaveLength(1)
        expect(turnable[0].point).toEqual({ x: 250, y: 240 })
        expect(turnable[0].joinedSpan).toEqual({ from: 0, to: 1000 })

        const turned = turnCrossing(root, turnable[0], measure)
        expect(shape(turned)).toBe('rows(cols(A, C), cols(B, D))')
        expect(paneBoxes(turned)).toEqual(paneBoxes(root))

        const back = turnOnly(turned)
        expect(shape(back)).toBe('cols(rows(A, B), rows(C, D))')
        expect(paneBoxes(back)).toEqual(paneBoxes(root))
    })

    it('offers nothing where the lines on either side are not level', () => {
        const root = cols(25, rows(30, pane('A'), pane('B')), rows(50, pane('C'), pane('D')))
        expect(workspaceCrossings(root, measure)).toEqual({ turnable: [], blocked: [] })
    })

    it('treats lines a saved layout rounded apart as level', () => {
        const root = cols(25, rows(30.4, pane('A'), pane('B')), rows(30, pane('C'), pane('D')))
        const { turnable } = workspaceCrossings(root, measure)
        expect(turnable.map((crossing) => crossing.brokenLine)).toEqual([
            { before: 243.2, after: 240 }
        ])
        expect(shape(turnCrossing(root, turnable[0], measure))).toBe('rows(cols(A, C), cols(B, D))')
    })

    it('joins lines across a row of three, one crossing at a time', () => {
        const root = cols(
            25,
            rows(40, pane('A'), pane('B')),
            cols(50, rows(40, pane('C'), pane('D')), rows(40, pane('E'), pane('F')))
        )
        const { turnable } = workspaceCrossings(root, measure)
        expect(turnable.map((crossing) => crossing.point)).toEqual([
            { x: 250, y: 320 },
            { x: 625, y: 320 }
        ])

        const once = turnCrossing(root, turnable[0], measure)
        expect(shape(once)).toBe('cols(rows(cols(A, C), cols(B, D)), rows(E, F))')
        expect(paneBoxes(once)).toEqual(paneBoxes(root))

        const next = workspaceCrossings(once, measure).turnable.sort(
            (a, b) => a.point.x - b.point.x
        )
        expect(next.map((crossing) => [crossing.point, crossing.joinedAxis])).toEqual([
            [{ x: 250, y: 320 }, 'vertical'],
            [{ x: 625, y: 320 }, 'horizontal']
        ])
        const twice = turnCrossing(once, next[1], measure)
        expect(shape(twice)).toBe('rows(cols(cols(A, C), E), cols(cols(B, D), F))')
        expect(paneBoxes(twice)).toEqual(paneBoxes(root))
    })

    it('marks a level crossing whose line would stop partway across a pane', () => {
        const root = cols(
            40,
            rows(70, cols(45, pane('A'), rows(50, pane('P'), pane('O'))), pane('H')),
            rows(35, pane('B'), pane('C'))
        )
        expect(workspaceCrossings(root, measure)).toEqual({
            turnable: [],
            blocked: [{ point: { x: 400, y: 280 }, reason: 'partway' }]
        })
    })

    it('joins a line to a strip edge, making a pane of the strip left without one beside it', () => {
        const tallOrder = measureWith({ Order: 120 })
        const root = cols(25, rows(22.5, pane('A'), pane('B')), rightColumnWithStrips())
        const { turnable } = workspaceCrossings(root, tallOrder)
        expect(turnable.map((crossing) => crossing.point)).toEqual([{ x: 250, y: 180 }])

        const turned = turnCrossing(root, turnable[0], tallOrder)
        expect(shape(turned)).toBe('rows(cols(A, rows(Players, Order)), cols(B, Board))')
        const strips = workspaceLayout(turned, tallOrder.stripHeight).panes.filter(
            (item) => item.pane.strip
        )
        expect(strips.map((item) => item.pane.id)).toEqual(['Players'])
        expect(paneBoxes(turned, tallOrder)).toEqual(paneBoxes(root, tallOrder))
    })

    it('refuses a join that would leave a strip-turned pane under the smallest size', () => {
        const root = cols(25, rows(15, pane('A'), pane('B')), rightColumnWithStrips())
        expect(workspaceCrossings(root, measure)).toEqual({
            turnable: [],
            blocked: [{ point: { x: 250, y: 120 }, reason: 'too-small' }]
        })
    })
})

describe('snapToLevel', () => {
    it('snaps a dragged divider level with a line across the line it ends at', () => {
        const left = rows(40, pane('A'), pane('B'))
        const root = cols(25, left, rows(30, pane('C'), pane('D')))
        expect(snapToLevel(root, left.id, 31, measure)).toEqual({
            ratio: 30,
            crossing: { x: 250, y: 240 }
        })
        expect(snapToLevel(root, left.id, 32, measure)).toBeUndefined()
    })

    it('ignores lines that do not meet the dragged divider at a crossing', () => {
        const left = rows(40, pane('A'), pane('B'))
        const root = cols(25, left, cols(50, pane('C'), rows(30, pane('E'), pane('F'))))
        expect(snapToLevel(root, left.id, 30.25, measure)).toBeUndefined()
    })

    it('passes over a nearer line that would leave a pane under the smallest size', () => {
        const left = rows(40, pane('A'), pane('B'))
        const right = rows(12.125, pane('C'), rows((7 / 703) * 100, pane('D'), pane('E')))
        const root = cols(25, left, right)
        const snap = snapToLevel(root, left.id, 12.5, measure)
        expect(snap?.ratio).toBeCloseTo(13)
        expect(snap?.crossing.y).toBeCloseTo(104)
    })
})
