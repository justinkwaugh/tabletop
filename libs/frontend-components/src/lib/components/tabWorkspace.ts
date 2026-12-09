export const MAX_WORKSPACE_PANES = 16

export type SplitAxis = 'horizontal' | 'vertical'
export type WorkspaceNode = WorkspacePane | WorkspaceSplit
export interface WorkspacePane {
    kind: 'pane'
    id: string
    tabs: string[]
    active: string | undefined
    /** Shows its one tab without a tab row, as tall as the content. */
    strip?: true
}
export interface WorkspaceSplit {
    kind: 'split'
    id: string
    axis: SplitAxis
    ratio: number
    first: WorkspaceNode
    second: WorkspaceNode
}
export interface WorkspaceRect {
    x: number
    y: number
    width: number
    height: number
    /** Pixels added to the percentage top and height, as strips take theirs from the panes beside them. */
    yPx: number
    heightPx: number
}
export interface PaneLayout extends WorkspaceRect {
    pane: WorkspacePane
    /** Whether the pane has the room of a strip, which one with no pane above or below it lacks. */
    strip: boolean
}
export interface DividerLayout extends WorkspaceRect {
    split: WorkspaceSplit
    /** Where a strip's edge puts the divider, which then swaps its sides but does not resize them. */
    fixedAt?: { y: number; yPx: number }
    betweenStrips: boolean
}

export interface WorkspaceInitialSplit {
    axis: SplitAxis
    first: readonly string[]
}

export function createWorkspace(
    tabs: readonly string[],
    selected?: string,
    initialSplit?: WorkspaceInitialSplit
): WorkspaceNode {
    function pane(id: string, ids: string[]): WorkspacePane {
        return {
            kind: 'pane',
            id,
            tabs: ids,
            active: selected && ids.includes(selected) ? selected : ids[0]
        }
    }
    if (!initialSplit) return pane('root', [...tabs])
    return {
        kind: 'split',
        id: 'initial-split',
        axis: initialSplit.axis,
        ratio: 50,
        first: pane(
            'root',
            tabs.filter((id) => initialSplit.first.includes(id))
        ),
        second: pane(
            'initial-second',
            tabs.filter((id) => !initialSplit.first.includes(id))
        )
    }
}

function isStrip(node: WorkspaceNode): boolean {
    if (node.kind === 'pane') return !!node.strip
    return isStrip(node.first) && isStrip(node.second)
}

export function workspaceLayout(
    root: WorkspaceNode,
    stripHeight: (pane: WorkspacePane) => number = () => 0
) {
    const panes: PaneLayout[] = []
    const dividers: DividerLayout[] = []
    function stripsHeight(node: WorkspaceNode): number {
        if (node.kind === 'pane') return stripHeight(node)
        const first = stripsHeight(node.first)
        const second = stripsHeight(node.second)
        return node.axis === 'vertical' ? Math.max(first, second) : first + second
    }
    function visit(node: WorkspaceNode, rect: WorkspaceRect, strip: boolean) {
        if (node.kind === 'pane') {
            panes.push({ ...rect, pane: node, strip })
            return
        }
        if (node.axis === 'horizontal') {
            const above = isStrip(node.first)
            const below = !above && isStrip(node.second)
            if (above || below) {
                const height = stripsHeight(above ? node.first : node.second)
                const rest = { ...rect, heightPx: rect.heightPx - height }
                const fitted = { ...rect, height: 0, heightPx: height }
                const first = above ? fitted : rest
                const second = above
                    ? { ...rest, yPx: rect.yPx + height }
                    : {
                          ...fitted,
                          y: rect.y + rect.height,
                          yPx: rect.yPx + rect.heightPx - height
                      }
                dividers.push({
                    ...rect,
                    split: node,
                    fixedAt: { y: second.y, yPx: second.yPx },
                    betweenStrips: strip
                })
                visit(node.first, first, above)
                visit(node.second, second, strip || below)
                return
            }
        }
        dividers.push({ ...rect, split: node, betweenStrips: strip })
        const fraction = node.ratio / 100
        const first =
            node.axis === 'vertical'
                ? { ...rect, width: rect.width * fraction }
                : {
                      ...rect,
                      height: rect.height * fraction,
                      heightPx: rect.heightPx * fraction
                  }
        const second =
            node.axis === 'vertical'
                ? { ...rect, x: rect.x + first.width, width: rect.width - first.width }
                : {
                      ...rect,
                      y: rect.y + first.height,
                      yPx: rect.yPx + first.heightPx,
                      height: rect.height - first.height,
                      heightPx: rect.heightPx - first.heightPx
                  }
        visit(node.first, first, strip)
        visit(node.second, second, strip)
    }
    visit(root, { x: 0, y: 0, width: 100, height: 100, yPx: 0, heightPx: 0 }, false)
    return { panes, dividers }
}

function updatePane(
    root: WorkspaceNode,
    id: string,
    update: (pane: WorkspacePane) => WorkspaceNode
): WorkspaceNode {
    if (root.kind === 'pane') return root.id === id ? update(root) : root
    return {
        ...root,
        first: updatePane(root.first, id, update),
        second: updatePane(root.second, id, update)
    }
}
function withTabs(pane: WorkspacePane, tabs: string[], active: string | undefined): WorkspacePane {
    const { strip, ...rest } = pane
    const kept = strip && tabs.length === 1
    return { ...rest, tabs, active, ...(kept ? { strip } : {}) }
}
export function showAsStrip(root: WorkspaceNode, id: string): WorkspaceNode {
    return updatePane(root, id, (pane) =>
        pane.tabs.length === 1 ? { ...pane, strip: true } : pane
    )
}
export function showAsPane(root: WorkspaceNode, id: string): WorkspaceNode {
    return updatePane(root, id, ({ strip: _, ...pane }) => pane)
}
/** Makes ordinary panes of the strips that have no pane above or below them. */
export function settleStrips(root: WorkspaceNode): WorkspaceNode {
    return workspaceLayout(root)
        .panes.filter((item) => item.pane.strip && !item.strip)
        .reduce((node, item) => showAsPane(node, item.pane.id), root)
}
export function uniqueIdsFor({ panes, dividers }: ReturnType<typeof workspaceLayout>) {
    const ids = new Set([
        ...panes.map((item) => item.pane.id),
        ...dividers.map((item) => item.split.id)
    ])
    return (base: string) => {
        let candidate = base
        for (let suffix = 2; ids.has(candidate); suffix++) candidate = `${base}-${suffix}`
        ids.add(candidate)
        return candidate
    }
}
export function splitPane(root: WorkspaceNode, id: string, axis: SplitAxis): WorkspaceNode {
    const layout = workspaceLayout(root)
    if (layout.panes.length >= MAX_WORKSPACE_PANES) return root
    const uniqueId = uniqueIdsFor(layout)
    return updatePane(root, id, (pane) => ({
        kind: 'split',
        id: uniqueId(`${id}-split-${axis}`),
        axis,
        ratio: 50,
        first: pane,
        second: { kind: 'pane', id: uniqueId(`${id}-${axis}`), tabs: [], active: undefined }
    }))
}
/** Where a pane can be put in whole: along a split's divider, or along one edge of the workspace. */
export type InsertPlace =
    { kind: 'divider'; split: string } | { kind: 'edge'; axis: SplitAxis; before: boolean }

export const InsertedShare = 24

/**
 * Puts an empty pane the whole length of a divider or edge. It takes its room from both sides of a
 * divider, or from the panes beside a strip, which keeps its height.
 */
export function insertPane(
    root: WorkspaceNode,
    place: InsertPlace
): { root: WorkspaceNode; pane: string } {
    const uniqueId = uniqueIdsFor(workspaceLayout(root))
    const inserted: WorkspacePane = {
        kind: 'pane',
        id: uniqueId('inserted'),
        tabs: [],
        active: undefined
    }
    const splitId = uniqueId('inserted-split')
    function beside(axis: SplitAxis, node: WorkspaceNode, before: boolean): WorkspaceSplit {
        return {
            kind: 'split',
            id: splitId,
            axis,
            ratio: before ? InsertedShare : 100 - InsertedShare,
            first: before ? inserted : node,
            second: before ? node : inserted
        }
    }
    function insert(node: WorkspaceNode): WorkspaceNode {
        if (node.kind === 'pane') return node
        if (place.kind !== 'divider' || node.id !== place.split)
            return { ...node, first: insert(node.first), second: insert(node.second) }
        if (node.axis === 'horizontal' && isStrip(node.first))
            return { ...node, second: beside(node.axis, node.second, true) }
        if (node.axis === 'horizontal' && isStrip(node.second))
            return { ...node, first: beside(node.axis, node.first, false) }
        const first = (node.ratio * (100 - InsertedShare)) / 100
        return {
            ...node,
            ratio: clampSplitRatio(first),
            second: {
                kind: 'split',
                id: splitId,
                axis: node.axis,
                ratio: clampSplitRatio((InsertedShare / (100 - first)) * 100),
                first: inserted,
                second: node.second
            }
        }
    }
    return {
        root: place.kind === 'divider' ? insert(root) : beside(place.axis, root, place.before),
        pane: inserted.id
    }
}
/** The pane a tab would leave empty, as the only one in it. */
export function paneOfLoneTab(root: WorkspaceNode, tab: string): string | undefined {
    return panesOf(root).find((pane) => pane.tabs.length === 1 && pane.tabs[0] === tab)?.id
}
export function activateTab(root: WorkspaceNode, tab: string): WorkspaceNode {
    if (root.kind === 'pane') return root.tabs.includes(tab) ? { ...root, active: tab } : root
    return { ...root, first: activateTab(root.first, tab), second: activateTab(root.second, tab) }
}
export function moveTab(
    root: WorkspaceNode,
    tab: string,
    destination: string,
    beforeTab?: string
): WorkspaceNode {
    const panes = workspaceLayout(root).panes
    const source = panes.find((item) => item.pane.tabs.includes(tab))?.pane
    if (!source || !panes.some((item) => item.pane.id === destination)) return root
    if (beforeTab === tab) return activateTab(root, tab)
    const removed = updatePane(root, source.id, (pane) => {
        const tabs = pane.tabs.filter((id) => id !== tab)
        return withTabs(pane, tabs, pane.active === tab ? tabs[0] : pane.active)
    })
    return updatePane(removed, destination, (pane) => {
        const tabs = [...pane.tabs]
        const index = beforeTab === undefined ? -1 : tabs.indexOf(beforeTab)
        tabs.splice(index < 0 ? tabs.length : index, 0, tab)
        return withTabs(pane, tabs, tab)
    })
}
export function moveTabAcross(
    root: WorkspaceNode,
    sides: readonly WorkspacePane[],
    tab: string,
    destination: string,
    beforeTab?: string
): { root: WorkspaceNode; sides: WorkspacePane[] } {
    let moved = moveTab(
        sides.reduce<WorkspaceNode>(
            (node, side) => ({
                kind: 'split',
                id: `across-${side.id}`,
                axis: 'vertical',
                ratio: 50,
                first: node,
                second: side
            }),
            root
        ),
        tab,
        destination,
        beforeTab
    )
    const placed: WorkspacePane[] = []
    for (let remaining = sides.length; remaining > 0; remaining--) {
        if (moved.kind !== 'split' || moved.second.kind !== 'pane')
            throw new Error('moveTab keeps the tree it is given')
        placed.unshift(moved.second)
        moved = moved.first
    }
    return { root: moved, sides: placed }
}
export const minSplitRatio = 5
export const maxSplitRatio = 95
export function clampSplitRatio(ratio: number): number {
    return Math.max(minSplitRatio, Math.min(maxSplitRatio, ratio))
}
export function resizeSplit(root: WorkspaceNode, id: string, ratio: number): WorkspaceNode {
    if (root.kind === 'pane') return root
    if (root.id === id) return { ...root, ratio: clampSplitRatio(ratio) }
    return {
        ...root,
        first: resizeSplit(root.first, id, ratio),
        second: resizeSplit(root.second, id, ratio)
    }
}

function panesOf(node: WorkspaceNode): WorkspacePane[] {
    return node.kind === 'pane' ? [node] : [...panesOf(node.first), ...panesOf(node.second)]
}
/** The pane that takes tabs left without one: the first that is not a strip, where there is one. */
export function homePane(panes: readonly WorkspacePane[]): WorkspacePane {
    return panes.find((pane) => !pane.strip) ?? panes[0]
}
export function mergeTabs(
    root: WorkspaceNode,
    from: WorkspacePane,
    into = homePane(panesOf(root)).id
): WorkspaceNode {
    if (!from.tabs.length) return root
    return updatePane(root, into, (pane) =>
        withTabs(pane, [...pane.tabs, ...from.tabs], pane.active ?? from.active)
    )
}
function siblingOf(root: WorkspaceNode, id: string): WorkspaceNode | undefined {
    if (root.kind === 'pane') return undefined
    if (root.first.id === id) return root.second
    if (root.second.id === id) return root.first
    return siblingOf(root.first, id) ?? siblingOf(root.second, id)
}
function withoutPane(root: WorkspaceNode, id: string): WorkspaceNode {
    if (root.kind === 'pane') return root
    if (root.first.id === id) return root.second
    if (root.second.id === id) return root.first
    return { ...root, first: withoutPane(root.first, id), second: withoutPane(root.second, id) }
}
/** Gives a pane's room to its sibling, and its tabs to the nearest pane that is not a strip. */
export function deletePane(root: WorkspaceNode, id: string): WorkspaceNode {
    const deleted = panesOf(root).find((pane) => pane.id === id)
    const sibling = siblingOf(root, id)
    if (!deleted || !sibling) return root
    const rest = withoutPane(root, id)
    const home = homePane([...panesOf(sibling), ...panesOf(rest)])
    return settleStrips(mergeTabs(rest, deleted, home.id))
}

export function swapSplit(root: WorkspaceNode, id: string): WorkspaceNode {
    if (root.kind === 'pane') return root
    if (root.id === id)
        return { ...root, ratio: 100 - root.ratio, first: root.second, second: root.first }
    return { ...root, first: swapSplit(root.first, id), second: swapSplit(root.second, id) }
}

export function addTab(root: WorkspaceNode, tab: string, pane: string): WorkspaceNode {
    if (workspaceLayout(root).panes.some((item) => item.pane.tabs.includes(tab)))
        return moveTab(root, tab, pane)
    return updatePane(root, pane, (item) => withTabs(item, [...item.tabs, tab], tab))
}

export function closeTab(root: WorkspaceNode, tab: string): WorkspaceNode {
    if (root.kind === 'split')
        return { ...root, first: closeTab(root.first, tab), second: closeTab(root.second, tab) }
    const tabs = root.tabs.filter((id) => id !== tab)
    return withTabs(root, tabs, root.active === tab ? tabs[0] : root.active)
}

export function orderPaneTabs(
    root: WorkspaceNode,
    id: string,
    tabs: readonly string[]
): WorkspaceNode {
    return updatePane(root, id, (pane) => ({ ...pane, tabs: [...tabs] }))
}

export function withdrawTabs(
    root: WorkspaceNode,
    tabs: readonly string[]
): { root: WorkspaceNode; withdrawn: string[] } {
    const present = new Set(workspaceLayout(root).panes.flatMap((item) => item.pane.tabs))
    const withdrawn = tabs.filter((tab) => present.has(tab))
    return { root: withdrawn.reduce(closeTab, root), withdrawn }
}

export interface TabDrag {
    tabs: readonly string[]
    tab: string
    offset: number
    rowHeight: number
}

export function tabDragIndex(drag: TabDrag): number {
    const start = drag.tabs.indexOf(drag.tab)
    return Math.max(
        0,
        Math.min(drag.tabs.length - 1, start + Math.round(drag.offset / drag.rowHeight))
    )
}

export function tabDragShift(drag: TabDrag, tab: string): number {
    const start = drag.tabs.indexOf(drag.tab)
    if (tab === drag.tab)
        return Math.max(
            -start * drag.rowHeight,
            Math.min((drag.tabs.length - 1 - start) * drag.rowHeight, drag.offset)
        )
    const index = tabDragIndex(drag)
    const position = drag.tabs.indexOf(tab)
    if (start < index && position > start && position <= index) return -drag.rowHeight
    if (index < start && position >= index && position < start) return drag.rowHeight
    return 0
}
