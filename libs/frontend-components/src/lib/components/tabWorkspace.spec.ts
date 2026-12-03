import { describe, expect, it } from 'vitest'
import {
    MAX_WORKSPACE_PANES,
    createWorkspace,
    activateTab,
    deletePane,
    insertPane,
    InsertedShare,
    closeTab,
    moveTab,
    moveTabAcross,
    orderPaneTabs,
    paneOfLoneTab,
    showAsPane,
    showAsStrip,
    tabDragIndex,
    tabDragShift,
    withdrawTabs,
    resizeSplit,
    splitPane,
    swapSplit,
    workspaceLayout,
    type WorkspaceNode
} from './tabWorkspace.js'
const initial = (): WorkspaceNode => ({
    kind: 'pane',
    id: 'root',
    tabs: ['map', 'market', 'sheet', 'tiles'],
    active: 'map'
})
it('allows repeated directions, caps the number of panes, and frees capacity on deletion', () => {
    for (const axis of ['horizontal', 'vertical'] as const) {
        let root = initial()
        for (let i = 1; i < MAX_WORKSPACE_PANES; i++) root = splitPane(root, 'root', axis)
        const layout = workspaceLayout(root)
        expect(layout.panes).toHaveLength(MAX_WORKSPACE_PANES)
        expect(new Set(layout.panes.map((item) => item.pane.id)).size).toBe(MAX_WORKSPACE_PANES)
        expect(new Set(layout.dividers.map((item) => item.split.id)).size).toBe(
            MAX_WORKSPACE_PANES - 1
        )
        for (const item of layout.panes) {
            expect(splitPane(root, item.pane.id, axis)).toEqual(root)
        }
        root = deletePane(root, layout.panes[1].pane.id)
        root = splitPane(root, 'root', axis)
        expect(workspaceLayout(root).panes).toHaveLength(MAX_WORKSPACE_PANES)
    }
})
it('moves tabs without losing or duplicating them, allowing empty panes', () => {
    let root = splitPane(initial(), 'root', 'vertical')
    for (const tab of ['map', 'market', 'sheet', 'tiles'])
        root = moveTab(root, tab, 'root-vertical')
    const panes = workspaceLayout(root).panes
    expect(panes[0].pane.tabs).toEqual([])
    expect(panes[0].pane.active).toBeUndefined()
    expect(panes[1].pane.tabs).toEqual(['map', 'market', 'sheet', 'tiles'])
    root = moveTab(root, 'map', 'root')
    expect(workspaceLayout(root).panes[0].pane.active).toBe('map')
    expect(workspaceLayout(activateTab(root, 'market')).panes[1].pane.active).toBe('market')
})
it('resizes only the chosen split and keeps panes within the workspace', () => {
    let root = splitPane(initial(), 'root', 'vertical')
    root = splitPane(root, 'root', 'horizontal')
    root = resizeSplit(root, 'root-split-horizontal', 99)
    const layout = workspaceLayout(root)
    expect(layout.dividers.map((item) => item.split.ratio)).toEqual([50, 95])
    expect(layout.panes.reduce((area, pane) => area + pane.width * pane.height, 0)).toBe(10000)
})
it('reorders tabs within and between panes and appends drops on empty tab-bar space', () => {
    let root = moveTab(initial(), 'tiles', 'root', 'market')
    expect(workspaceLayout(root).panes[0].pane.tabs).toEqual(['map', 'tiles', 'market', 'sheet'])
    root = moveTab(root, 'map', 'root')
    expect(workspaceLayout(root).panes[0].pane.tabs).toEqual(['tiles', 'market', 'sheet', 'map'])
    expect(moveTab(root, 'market', 'root', 'market')).toEqual(activateTab(root, 'market'))
})
it('deletes panes and expands siblings without losing tabs', () => {
    let root = splitPane(initial(), 'root', 'vertical')
    expect(workspaceLayout(deletePane(root, 'root')).panes[0].pane.tabs).toEqual([
        'map',
        'market',
        'sheet',
        'tiles'
    ])
    root = splitPane(root, 'root-vertical', 'horizontal')
    root = deletePane(root, 'root-vertical')
    expect(workspaceLayout(root).panes).toHaveLength(2)
    root = deletePane(root, 'root-vertical-horizontal')
    expect(root).toEqual(initial())
})

it('merges populated panes into a surviving sibling subtree and cannot delete the last pane', () => {
    let root = splitPane(initial(), 'root', 'vertical')
    root = moveTab(root, 'market', 'root-vertical')
    root = splitPane(root, 'root', 'horizontal')
    root = moveTab(root, 'sheet', 'root-horizontal')
    root = deletePane(root, 'root-vertical')
    expect(workspaceLayout(root).panes.map((item) => item.pane.tabs)).toEqual([
        ['map', 'tiles', 'market'],
        ['sheet']
    ])
    root = deletePane(root, 'root-horizontal')
    expect(workspaceLayout(root).panes[0].pane.tabs).toEqual(['map', 'tiles', 'market', 'sheet'])
    expect(deletePane(root, 'root')).toEqual(root)
})

it('initializes a half split with each tab in exactly one pane and selection preserved', () => {
    const tabs = ['map', 'market', 'sheet', 'tiles', 'actions']
    const layout = workspaceLayout(
        createWorkspace(tabs, 'map', { axis: 'horizontal', first: ['actions'] })
    )
    expect(layout.panes.map((item) => item.pane.tabs)).toEqual([
        ['actions'],
        ['map', 'market', 'sheet', 'tiles']
    ])
    expect(layout.panes.map((item) => item.pane.active)).toEqual(['actions', 'map'])
    expect(layout.panes.map((item) => item.height)).toEqual([50, 50])
    expect(workspaceLayout(createWorkspace(tabs, 'market')).panes[0].pane.active).toBe('market')
})

it('swaps entire split branches while preserving each branch size', () => {
    let root = splitPane(initial(), 'root', 'vertical')
    root = resizeSplit(root, 'root-split-vertical', 35)
    root = splitPane(root, 'root', 'horizontal')
    const swapped = swapSplit(root, 'root-split-vertical')
    expect(swapped.kind === 'split' && swapped.ratio).toBe(65)
    expect(workspaceLayout(swapped).panes.map((item) => item.pane.id)).toEqual([
        'root-vertical',
        'root',
        'root-horizontal'
    ])
    expect(swapSplit(swapped, 'root-split-vertical')).toEqual(root)
})

it('orders a pane without changing its active tab', () => {
    const split = splitPane(initial(), 'root', 'vertical')
    const ordered = orderPaneTabs(split, 'root', ['tiles', 'sheet', 'market', 'map'])
    expect(workspaceLayout(ordered).panes[0].pane).toMatchObject({
        tabs: ['tiles', 'sheet', 'market', 'map'],
        active: 'map'
    })
})

it('withdraws only the tabs present, leaving the rest of the workspace intact', () => {
    const split = splitPane(initial(), 'root', 'vertical')
    const second = workspaceLayout(split).panes[1].pane.id
    const moved = moveTab(split, 'tiles', second)
    const { root, withdrawn } = withdrawTabs(moved, ['tiles', 'players', 'market'])
    expect(withdrawn).toEqual(['tiles', 'market'])
    expect(workspaceLayout(root).panes.map((item) => item.pane.tabs)).toEqual([
        ['map', 'sheet'],
        []
    ])
})

it('previews a tab drag by whole rows, clamped to the list', () => {
    const tabs = ['map', 'market', 'sheet', 'tiles']
    const drag = { tabs, tab: 'market', rowHeight: 20, offset: 31 }
    expect(tabDragIndex(drag)).toBe(3)
    expect(tabs.map((tab) => tabDragShift(drag, tab))).toEqual([0, 31, -20, -20])
    const up = { ...drag, offset: -90 }
    expect(tabDragIndex(up)).toBe(0)
    expect(tabs.map((tab) => tabDragShift(up, tab))).toEqual([20, -20, 0, 0])
})
it('moves tabs between the main tree and side panes', () => {
    const side = (id: string, tabs: string[]) => ({
        kind: 'pane' as const,
        id,
        tabs,
        active: tabs[0]
    })
    const split = splitPane(initial(), 'root', 'vertical')
    const toEnd = moveTabAcross(split, [side('fixed', ['players']), side('end', [])], 'map', 'end')
    expect(toEnd.sides.map((pane) => pane.tabs)).toEqual([['players'], ['map']])
    expect(toEnd.sides[1].active).toBe('map')
    expect(workspaceLayout(toEnd.root).panes.map((item) => item.pane.tabs)).toEqual([
        ['market', 'sheet', 'tiles'],
        []
    ])
    const toFixed = moveTabAcross(toEnd.root, toEnd.sides, 'map', 'fixed', 'players')
    expect(toFixed.sides.map((pane) => pane.tabs)).toEqual([['map', 'players'], []])
    expect(toFixed.root).toEqual(toEnd.root)
})

const pane = (id: string, tabs: string[] = [id]): WorkspaceNode => ({
    kind: 'pane',
    id,
    tabs,
    active: tabs[0]
})
const rows = (id: string, ratio: number, first: WorkspaceNode, second: WorkspaceNode) =>
    ({ kind: 'split', id, axis: 'horizontal', ratio, first, second }) satisfies WorkspaceNode

describe('insertPane', () => {
    const root = rows('rows', 50, pane('top'), pane('bottom'))
    const heights = (node: WorkspaceNode) =>
        workspaceLayout(node).panes.map((item) => [item.pane.id, Math.round(item.height)])

    it('takes a divider’s new pane from both sides alike', () => {
        const inserted = insertPane(root, { kind: 'divider', split: 'rows' })
        expect(heights(inserted.root)).toEqual([
            ['top', 38],
            [inserted.pane, InsertedShare],
            ['bottom', 38]
        ])
    })
    it('takes an edge’s new pane from the whole workspace', () => {
        const before = insertPane(root, { kind: 'edge', axis: 'horizontal', before: true })
        expect(heights(before.root)).toEqual([
            [before.pane, InsertedShare],
            ['top', 38],
            ['bottom', 38]
        ])
        const after = insertPane(root, { kind: 'edge', axis: 'vertical', before: false })
        expect(workspaceLayout(after.root).panes.at(-1)).toMatchObject({
            x: 100 - InsertedShare,
            height: 100,
            pane: { id: after.pane, tabs: [] }
        })
    })
    it('closes a pane whose only tab is moved into a new one', () => {
        expect(paneOfLoneTab(root, 'top')).toBe('top')
        const two = rows('rows', 50, pane('top', ['a', 'b']), pane('bottom'))
        expect(paneOfLoneTab(two, 'a')).toBeUndefined()
        expect(paneOfLoneTab(two, 'none')).toBeUndefined()
    })
    it('gives each inserted pane its own id', () => {
        const first = insertPane(root, { kind: 'divider', split: 'rows' })
        const second = insertPane(first.root, { kind: 'edge', axis: 'vertical', before: true })
        expect(second.pane).not.toBe(first.pane)
        expect(workspaceLayout(second.root).panes).toHaveLength(4)
    })
})

const strip = (id: string): WorkspaceNode => ({
    kind: 'pane',
    id,
    tabs: [id],
    active: id,
    strip: true
})
const cols = (id: string, ratio: number, first: WorkspaceNode, second: WorkspaceNode) =>
    ({ kind: 'split', id, axis: 'vertical', ratio, first, second }) satisfies WorkspaceNode

describe('strips', () => {
    const stripHeight =
        (heights: Record<string, number> = {}) =>
        (candidate: { id: string }) =>
            heights[candidate.id] ?? 40
    const boxes = (node: WorkspaceNode, heights?: Record<string, number>) =>
        workspaceLayout(node, stripHeight(heights)).panes.map(
            ({ pane: { id }, y, yPx, height, heightPx, strip }) => ({
                id,
                y,
                yPx,
                height,
                heightPx,
                strip
            })
        )
    const panes = (node: WorkspaceNode) =>
        workspaceLayout(node).panes.map(({ pane, strip }) => [pane.id, pane.tabs, strip])

    it('take their own height from the pane below or above', () => {
        expect(boxes(rows('rows', 30, strip('strip'), pane('rest')))).toEqual([
            { id: 'strip', y: 0, yPx: 0, height: 0, heightPx: 40, strip: true },
            { id: 'rest', y: 0, yPx: 40, height: 100, heightPx: -40, strip: false }
        ])
        expect(boxes(rows('rows', 30, pane('rest'), strip('strip')))).toEqual([
            { id: 'rest', y: 0, yPx: 0, height: 100, heightPx: -40, strip: false },
            { id: 'strip', y: 100, yPx: -40, height: 0, heightPx: 40, strip: true }
        ])
    })
    it('stack, and leave the divider between them where it is', () => {
        const strips = rows('strips', 50, strip('a'), strip('b'))
        const root = rows('rows', 50, strips, pane('rest'))
        const heights = { a: 30, b: 20 }
        expect(boxes(root, heights).map(({ yPx, heightPx }) => [yPx, heightPx])).toEqual([
            [0, 30],
            [30, 20],
            [50, -50]
        ])
        const { dividers } = workspaceLayout(root, stripHeight(heights))
        expect(
            dividers.map(({ split, fixedAt, betweenStrips }) => [split.id, fixedAt, betweenStrips])
        ).toEqual([
            ['rows', { y: 0, yPx: 50 }, false],
            ['strips', { y: 0, yPx: 30 }, true]
        ])
    })
    it('are panes where none is above or below them', () => {
        const beside = cols('cols', 50, strip('strip'), pane('rest'))
        expect(boxes(beside).map(({ height, strip }) => [height, strip])).toEqual([
            [100, false],
            [100, false]
        ])
    })
    it('keep their height when a pane is inserted along their edge', () => {
        for (const root of [
            rows('rows', 30, strip('strip'), pane('rest')),
            rows('rows', 70, pane('rest'), strip('strip'))
        ]) {
            const inserted = insertPane(root, { kind: 'divider', split: 'rows' })
            const byId = new Map(boxes(inserted.root).map((box) => [box.id, box]))
            expect(byId.get('strip')).toMatchObject({ height: 0, heightPx: 40, strip: true })
            expect(byId.get(inserted.pane)?.height).toBeCloseTo(InsertedShare)
            expect(byId.get('rest')?.height).toBeCloseTo(100 - InsertedShare)
        }
    })
    it('take no tabs from a deleted pane while another can', () => {
        const root = rows('rows', 50, rows('top', 30, strip('a'), pane('map')), pane('market'))
        expect(panes(deletePane(root, 'market'))).toEqual([
            ['a', ['a'], true],
            ['map', ['map', 'market'], false]
        ])
        expect(panes(deletePane(root, 'map'))).toEqual([
            ['a', ['a'], true],
            ['market', ['market', 'map'], false]
        ])
    })
    it('end when their tab is joined, leaves, or loses the pane below', () => {
        const root = rows('rows', 30, strip('a'), pane('map'))
        const ended = [
            deletePane(root, 'map'),
            moveTab(root, 'map', 'a'),
            closeTab(root, 'a'),
            deletePane(cols('cols', 50, root, pane('side')), 'map')
        ]
        for (const node of ended)
            expect(workspaceLayout(node).panes.every(({ pane }) => !pane.strip)).toBe(true)
    })
    it('are shown of a lone tab, and as a pane again', () => {
        const root = rows('rows', 30, pane('a'), pane('b', ['b', 'c']))
        const shown = showAsStrip(root, 'a')
        expect(panes(shown)[0]).toEqual(['a', ['a'], true])
        expect(showAsStrip(root, 'b')).toEqual(root)
        expect(showAsPane(shown, 'a')).toEqual(root)
    })
})
