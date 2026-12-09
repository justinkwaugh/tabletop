import { assertExists, type RectangleDimensions } from '@tabletop/common'
import {
    insertPane,
    workspaceLayout,
    type DividerLayout,
    type InsertPlace,
    type PaneLayout,
    type SplitAxis,
    type WorkspaceNode,
    type WorkspacePane,
    type WorkspaceRect
} from './tabWorkspace.js'

export function paneSize(rect: WorkspaceRect, workspace: RectangleDimensions): RectangleDimensions {
    return {
        width: (workspace.width * rect.width) / 100,
        height: (workspace.height * rect.height) / 100 + rect.heightPx
    }
}

/** Whether every pane a change makes smaller is left at least the smallest size. */
export function panesFit(
    before: readonly PaneLayout[],
    after: readonly PaneLayout[],
    workspace: RectangleDimensions,
    smallest: number
): boolean {
    const sizes = new Map(before.map((item) => [item.pane.id, paneSize(item, workspace)]))
    return after.every((item) => {
        if (item.strip) return true
        const { width, height } = paneSize(item, workspace)
        const had = sizes.get(item.pane.id)
        return (
            (width >= smallest || (had && width >= had.width - 1)) &&
            (height >= smallest || (had && height >= had.height - 1))
        )
    })
}

/** Where a divider's line runs: across at `x` where vertical, and down at `y` otherwise. */
export function dividerLine(item: DividerLayout): { x: number; y: number; yPx: number } {
    const fraction = item.split.ratio / 100
    if (item.split.axis === 'vertical')
        return { x: item.x + item.width * fraction, y: item.y, yPx: item.yPx }
    return {
        x: item.x,
        ...(item.fixedAt ?? {
            y: item.y + item.height * fraction,
            yPx: item.yPx + item.heightPx * fraction
        })
    }
}

export type InsertZone = {
    key: string
    place: InsertPlace
    style: string
}

const edgeDepth = 12

/** Where a dragged tab can be dropped to open a pane whole: the workspace's edges and its dividers. */
export function insertZones(dividers: readonly DividerLayout[]): InsertZone[] {
    return [...edgeZones('horizontal'), ...edgeZones('vertical'), ...dividers.map(dividerZone)]
}

export function insertedRect(
    root: WorkspaceNode,
    place: InsertPlace,
    stripHeight: (pane: WorkspacePane) => number
): WorkspaceRect {
    const inserted = insertPane(root, place)
    const item = workspaceLayout(inserted.root, stripHeight).panes.find(
        (item) => item.pane.id === inserted.pane
    )
    assertExists(item, 'An inserted pane is laid out')
    return item
}

function edgeZones(axis: SplitAxis): InsertZone[] {
    const rows = axis === 'horizontal'
    const span = rows ? 'left: 0; right: 0' : 'top: 0; bottom: 0'
    const depth = rows ? 'height' : 'width'
    return [true, false].map((before) => {
        const side = rows ? (before ? 'top' : 'bottom') : before ? 'left' : 'right'
        return {
            key: side,
            place: { kind: 'edge', axis, before },
            style: `${side}: 0; ${span}; ${depth}: ${edgeDepth}px`
        }
    })
}

function dividerZone(item: DividerLayout): InsertZone {
    const line = dividerLine(item)
    const style =
        item.split.axis === 'vertical'
            ? `top: calc(${item.y}% + ${item.yPx}px); height: calc(${item.height}% + ${item.heightPx}px); left: calc(${line.x}% - 10px); width: 20px`
            : // Reaches further up than down, where the tab row below takes drops of its own.
              `left: ${item.x}%; width: ${item.width}%; top: calc(${line.y}% + ${line.yPx - 16}px); height: 22px`
    return { key: item.split.id, place: { kind: 'divider', split: item.split.id }, style }
}
