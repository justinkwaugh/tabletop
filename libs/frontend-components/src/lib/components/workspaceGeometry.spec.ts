import { describe, expect, it } from 'vitest'
import { showAsStrip, splitPane, workspaceLayout, type WorkspaceNode } from './tabWorkspace.js'
import { dividerLine, insertedRect, insertZones, paneSize, panesFit } from './workspaceGeometry.js'

const initial: WorkspaceNode = { kind: 'pane', id: 'root', tabs: ['map'], active: 'map' }
const rows = splitPane(initial, 'root', 'horizontal')
const cols = splitPane(initial, 'root', 'vertical')
const workspace = { width: 1000, height: 600 }
const panes = (root: WorkspaceNode) => workspaceLayout(root).panes
const strip = (root: WorkspaceNode) => workspaceLayout(showAsStrip(root, 'root'), () => 40)

it('sizes a pane from its percentages and a strip’s pixels', () => {
    expect(panes(cols).map((item) => paneSize(item, workspace))).toEqual([
        { width: 500, height: 600 },
        { width: 500, height: 600 }
    ])
    expect(strip(rows).panes.map((item) => paneSize(item, workspace))).toEqual([
        { width: 1000, height: 40 },
        { width: 1000, height: 560 }
    ])
})

describe('a change', () => {
    const fits = (before: WorkspaceNode, after: WorkspaceNode, smallest: number) =>
        panesFit(panes(before), panes(after), workspace, smallest)

    it('fits while every pane it makes smaller keeps the smallest size', () => {
        expect(fits(initial, rows, 300)).toBe(true)
        expect(fits(initial, rows, 301)).toBe(false)
    })
    it('fits beside a pane that was already too small and is left as it was', () => {
        const before = splitPane(cols, 'root', 'vertical')
        const after = splitPane(before, 'root-vertical', 'horizontal')
        expect(fits(before, after, 260)).toBe(true)
    })
    it('never counts a strip as too small', () => {
        expect(panesFit(panes(rows), strip(rows).panes, workspace, 200)).toBe(true)
    })
})

it('runs a divider between its two sides, or along a strip', () => {
    expect(dividerLine(workspaceLayout(cols).dividers[0])).toEqual({ x: 50, y: 0, yPx: 0 })
    expect(dividerLine(workspaceLayout(rows).dividers[0])).toEqual({ x: 0, y: 50, yPx: 0 })
    expect(dividerLine(strip(rows).dividers[0])).toEqual({ x: 0, y: 0, yPx: 40 })
})

it('offers every edge and divider', () => {
    const { dividers } = workspaceLayout(rows)
    expect(insertZones(dividers).map((zone) => zone.key)).toEqual([
        'top',
        'bottom',
        'left',
        'right',
        dividers[0].split.id
    ])
})

it('previews the room an inserted pane takes, below a strip as between two panes', () => {
    const place = { kind: 'divider' as const, split: 'root-split-horizontal' }
    expect(insertedRect(rows, place, () => 40)).toMatchObject({ y: 38, height: 24, heightPx: 0 })
    const below = insertedRect(showAsStrip(rows, 'root'), place, () => 40)
    expect(below).toMatchObject({ y: 0, yPx: 40, height: 24 })
    expect(below.heightPx).toBeCloseTo(-9.6)
})
