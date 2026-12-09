import {
    assertExists,
    type BoundingBox,
    type Point,
    type RectangleDimensions
} from '@tabletop/common'
import { pointDistance } from '../utils/pointDistance.js'
import {
    settleStrips,
    uniqueIdsFor,
    workspaceLayout,
    type DividerLayout,
    type SplitAxis,
    type WorkspaceNode,
    type WorkspacePane
} from './tabWorkspace.js'
import { dividerLine, paneSize, panesFit } from './workspaceGeometry.js'

export interface WorkspaceMeasure {
    size: RectangleDimensions
    stripHeight: (pane: WorkspacePane) => number
    smallestPane: number
}
type NewId = (base: string) => string

interface PixelSplit {
    kind: 'split'
    id: string
    axis: SplitAxis
    at: number
    first: PixelNode
    second: PixelNode
}
type PixelNode = WorkspacePane | PixelSplit
interface CutHalves {
    before: PixelNode
    after: PixelNode
}
interface Detached {
    member: PixelNode
    rest?: { node: PixelNode; at: number }
}
interface Row {
    members: PixelNode[]
    boundaries: number[]
    boundarySplits: string[]
}
interface PixelDivider {
    id: string
    axis: SplitAxis
    at: number
    from: number
    to: number
}
export interface Span {
    from: number
    to: number
}
export interface BrokenLine {
    before: number
    after: number
}
export interface WorkspaceCrossing {
    through: string
    joinedAxis: SplitAxis
    point: Point
    brokenLine: BrokenLine
    joinedSpan: Span
}
export interface BlockedCrossing {
    point: Point
    reason: 'partway' | 'too-small'
}
export interface WorkspaceCrossings {
    turnable: WorkspaceCrossing[]
    blocked: BlockedCrossing[]
}
export interface Snap {
    ratio: number
    crossing: Point
}

const SameLineTolerance = 1
const SnapDistance = 10
// Saved layouts round each ratio to a whole percent, so lines a snap made level drift a few
// pixels apart on reload; anything still within snapping distance counts as level.
const LevelTolerance = SnapDistance

function within(a: number, b: number, tolerance: number) {
    return Math.abs(a - b) <= tolerance
}
export function atSamePoint(a: Point, b: Point) {
    return pointDistance(a, b) <= SameLineTolerance
}
function otherAxis(axis: SplitAxis): SplitAxis {
    return axis === 'vertical' ? 'horizontal' : 'vertical'
}
function pixelsAcross(percent: number, size: RectangleDimensions) {
    return (percent * size.width) / 100
}
function pixelsDown(percent: number, pixels: number, size: RectangleDimensions) {
    return (percent * size.height) / 100 + pixels
}
function pixelDivider(item: DividerLayout, size: RectangleDimensions): PixelDivider {
    const line = dividerLine(item)
    const { id, axis } = item.split
    return axis === 'vertical'
        ? {
              id,
              axis,
              at: pixelsAcross(line.x, size),
              from: pixelsDown(item.y, item.yPx, size),
              to: pixelsDown(item.y + item.height, item.yPx + item.heightPx, size)
          }
        : {
              id,
              axis,
              at: pixelsDown(line.y, line.yPx, size),
              from: pixelsAcross(item.x, size),
              to: pixelsAcross(item.x + item.width, size)
          }
}
function toPixels(node: WorkspaceNode, lines: ReadonlyMap<string, number>): PixelNode {
    if (node.kind === 'pane') return node
    const at = lines.get(node.id)
    assertExists(at, 'Every split has a laid-out divider')
    return {
        kind: 'split',
        id: node.id,
        axis: node.axis,
        at,
        first: toPixels(node.first, lines),
        second: toPixels(node.second, lines)
    }
}
function halves(axis: SplitAxis, at: number, box: BoundingBox): [BoundingBox, BoundingBox] {
    return axis === 'vertical'
        ? [
              { ...box, width: at - box.x },
              { ...box, x: at, width: box.x + box.width - at }
          ]
        : [
              { ...box, height: at - box.y },
              { ...box, y: at, height: box.y + box.height - at }
          ]
}
function toRatios(node: PixelNode, box: BoundingBox): WorkspaceNode {
    if (node.kind === 'pane') return node
    const [first, second] = halves(node.axis, node.at, box)
    const ratio =
        node.axis === 'vertical'
            ? ((node.at - box.x) / box.width) * 100
            : ((node.at - box.y) / box.height) * 100
    return {
        kind: 'split',
        id: node.id,
        axis: node.axis,
        ratio,
        first: toRatios(node.first, first),
        second: toRatios(node.second, second)
    }
}
function measuredWorkspace(root: WorkspaceNode, { size, stripHeight }: WorkspaceMeasure) {
    const layout = workspaceLayout(root, stripHeight)
    const dividers = layout.dividers.map((item) => pixelDivider(item, size))
    return {
        layout,
        dividers,
        pixels: toPixels(root, new Map(dividers.map((line) => [line.id, line.at]))),
        newId: uniqueIdsFor(layout),
        box: { x: 0, y: 0, ...size }
    }
}

function cutAcross(
    node: PixelNode,
    axis: SplitAxis,
    at: number,
    newId: NewId
): CutHalves | undefined {
    if (node.kind === 'pane') return undefined
    if (node.axis === axis) {
        if (within(node.at, at, SameLineTolerance))
            return { before: node.first, after: node.second }
        if (at < node.at) {
            const inner = cutAcross(node.first, axis, at, newId)
            return inner && { before: inner.before, after: { ...node, first: inner.after } }
        }
        const inner = cutAcross(node.second, axis, at, newId)
        return inner && { before: { ...node, second: inner.before }, after: inner.after }
    }
    const first = cutAcross(node.first, axis, at, newId)
    const second = cutAcross(node.second, axis, at, newId)
    if (!first || !second) return undefined
    return {
        before: { ...node, first: first.before, second: second.before },
        after: { ...node, id: newId(`${node.id}-after`), first: first.after, second: second.after }
    }
}
function linesOf(node: PixelNode, axis: SplitAxis): number[] {
    if (node.kind === 'pane') return []
    return [
        ...(node.axis === axis ? [node.at] : []),
        ...linesOf(node.first, axis),
        ...linesOf(node.second, axis)
    ]
}
function rowOf(node: PixelNode, axis: SplitAxis): Row {
    if (node.kind === 'pane' || node.axis !== axis)
        return { members: [node], boundaries: [], boundarySplits: [] }
    const first = rowOf(node.first, axis)
    const second = rowOf(node.second, axis)
    return {
        members: [...first.members, ...second.members],
        boundaries: [...first.boundaries, node.at, ...second.boundaries],
        boundarySplits: [...first.boundarySplits, node.id, ...second.boundarySplits]
    }
}
function brokenLines(before: PixelNode, after: PixelNode, axis: SplitAxis): BrokenLine[] {
    const afterLines = linesOf(after, axis)
    return linesOf(before, axis)
        .filter(
            (at, index, all) =>
                all.findIndex((other) => within(other, at, SameLineTolerance)) === index
        )
        .flatMap((at) => {
            const level = afterLines
                .filter((other) => within(other, at, LevelTolerance))
                .sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0]
            return level === undefined ? [] : [{ before: at, after: level }]
        })
}
function rowCrossings(head: PixelSplit, box: BoundingBox, newId: NewId): WorkspaceCrossing[] {
    const { members, boundaries, boundarySplits } = rowOf(head, head.axis)
    const joinedAxis = otherAxis(head.axis)
    const vertical = head.axis === 'vertical'
    const start = vertical ? box.x : box.y
    const end = start + (vertical ? box.width : box.height)
    return boundaries.flatMap((boundary, index) => {
        const [before, after] = [members[index], members[index + 1]]
        const joinedSpan = {
            from: index === 0 ? start : boundaries[index - 1],
            to: index + 1 === boundaries.length ? end : boundaries[index + 1]
        }
        return brokenLines(before, after, joinedAxis)
            .filter(
                (line) =>
                    cutAcross(before, joinedAxis, line.before, newId) &&
                    cutAcross(after, joinedAxis, line.after, newId)
            )
            .map((brokenLine) => ({
                through: boundarySplits[index],
                joinedAxis,
                point: vertical
                    ? { x: boundary, y: brokenLine.before }
                    : { x: brokenLine.before, y: boundary },
                brokenLine,
                joinedSpan
            }))
    })
}
function joinableCrossings(root: PixelNode, box: BoundingBox, newId: NewId) {
    const found: WorkspaceCrossing[] = []
    function visit(node: PixelNode, area: BoundingBox, parentAxis?: SplitAxis) {
        if (node.kind === 'pane') return
        if (node.axis !== parentAxis) found.push(...rowCrossings(node, area, newId))
        const [first, second] = halves(node.axis, node.at, area)
        visit(node.first, first, node.axis)
        visit(node.second, second, node.axis)
    }
    visit(root, box)
    return found
}
function meetingPoints(dividers: readonly PixelDivider[]): Point[] {
    return dividers.flatMap((line) =>
        dividers
            .filter(
                (other) =>
                    other.axis === line.axis &&
                    within(other.from, line.to, SameLineTolerance) &&
                    within(other.at, line.at, LevelTolerance)
            )
            .map(() =>
                line.axis === 'vertical' ? { x: line.at, y: line.to } : { x: line.to, y: line.at }
            )
    )
}

function detach(node: PixelNode, axis: SplitAxis, end: 'first' | 'second'): Detached {
    if (node.kind === 'pane' || node.axis !== axis) return { member: node }
    const inner = detach(node[end], axis, end)
    const kept = end === 'first' ? node.second : node.first
    if (!inner.rest) return { member: inner.member, rest: { node: kept, at: node.at } }
    const rest =
        end === 'first' ? { ...node, first: inner.rest.node } : { ...node, second: inner.rest.node }
    return { member: inner.member, rest: { node: rest, at: inner.rest.at } }
}
function joinAcross(split: PixelSplit, crossing: WorkspaceCrossing, newId: NewId): PixelNode {
    const before = detach(split.first, split.axis, 'second')
    const after = detach(split.second, split.axis, 'first')
    const beforeHalves = cutAcross(
        before.member,
        crossing.joinedAxis,
        crossing.brokenLine.before,
        newId
    )
    const afterHalves = cutAcross(
        after.member,
        crossing.joinedAxis,
        crossing.brokenLine.after,
        newId
    )
    assertExists(beforeHalves, "A turnable crossing's line runs across the pane before it")
    assertExists(afterHalves, "A turnable crossing's line runs across the pane after it")
    const sideBySide = (first: PixelNode, second: PixelNode, at: number): PixelSplit => ({
        kind: 'split',
        id: newId(`${split.id}-beside`),
        axis: split.axis,
        at,
        first,
        second
    })
    const joined: PixelSplit = {
        kind: 'split',
        id: newId(`${split.id}-joined`),
        axis: crossing.joinedAxis,
        at: crossing.brokenLine.before,
        first: { ...split, first: beforeHalves.before, second: afterHalves.before },
        second: sideBySide(beforeHalves.after, afterHalves.after, split.at)
    }
    const withAfter = after.rest ? sideBySide(joined, after.rest.node, after.rest.at) : joined
    return before.rest ? sideBySide(before.rest.node, withAfter, before.rest.at) : withAfter
}
function replaceSplit(
    node: PixelNode,
    id: string,
    update: (split: PixelSplit) => PixelNode
): PixelNode {
    if (node.kind === 'pane') return node
    if (node.id === id) return update(node)
    return {
        ...node,
        first: replaceSplit(node.first, id, update),
        second: replaceSplit(node.second, id, update)
    }
}
function turned(
    workspace: ReturnType<typeof measuredWorkspace>,
    crossing: WorkspaceCrossing
): WorkspaceNode {
    const { pixels, newId, box } = workspace
    const joined = replaceSplit(pixels, crossing.through, (split) =>
        joinAcross(split, crossing, newId)
    )
    return settleStrips(toRatios(joined, box))
}

export function turnCrossing(
    root: WorkspaceNode,
    crossing: WorkspaceCrossing,
    measure: WorkspaceMeasure
): WorkspaceNode {
    return turned(measuredWorkspace(root, measure), crossing)
}

export function workspaceCrossings(
    root: WorkspaceNode,
    measure: WorkspaceMeasure
): WorkspaceCrossings {
    const workspace = measuredWorkspace(root, measure)
    const panesBefore = workspace.layout.panes.filter((item) => !item.pane.strip)
    const fits = (crossing: WorkspaceCrossing) =>
        panesFit(
            panesBefore,
            workspaceLayout(turned(workspace, crossing), measure.stripHeight).panes,
            measure.size,
            measure.smallestPane
        )
    const joinable = joinableCrossings(workspace.pixels, workspace.box, workspace.newId)
    const turnable = joinable.filter(fits)
    const tooSmall = joinable.filter((crossing) => !turnable.includes(crossing))
    const partway = meetingPoints(workspace.dividers).filter(
        (point) => !joinable.some((crossing) => atSamePoint(crossing.point, point))
    )
    return {
        turnable,
        blocked: [
            ...tooSmall.map(({ point }) => ({ point, reason: 'too-small' as const })),
            ...partway.map((point) => ({ point, reason: 'partway' as const }))
        ]
    }
}

export function snapToLevel(
    root: WorkspaceNode,
    dragged: string,
    ratio: number,
    measure: WorkspaceMeasure
): Snap | undefined {
    const { size, stripHeight, smallestPane } = measure
    const layout = workspaceLayout(root, stripHeight)
    const item = layout.dividers.find((divider) => divider.split.id === dragged)
    assertExists(item, 'A dragged divider is laid out')
    const line = pixelDivider(item, size)
    const vertical = line.axis === 'vertical'
    const origin = vertical ? pixelsAcross(item.x, size) : pixelsDown(item.y, item.yPx, size)
    const { width, height } = paneSize(item, size)
    const extent = vertical ? width : height
    const at = origin + (extent * ratio) / 100
    const smallestRatio = (smallestPane / extent) * 100
    return layout.dividers
        .map((other) => pixelDivider(other, size))
        .flatMap((other) => {
            if (other.axis !== line.axis || other.id === line.id) return []
            if (!within(other.at, at, SnapDistance)) return []
            const meet = within(other.to, line.from, SameLineTolerance)
                ? line.from
                : within(other.from, line.to, SameLineTolerance)
                  ? line.to
                  : undefined
            if (meet === undefined) return []
            return [
                {
                    ratio: ((other.at - origin) / extent) * 100,
                    crossing: vertical ? { x: other.at, y: meet } : { x: meet, y: other.at },
                    distance: Math.abs(other.at - at)
                }
            ]
        })
        .filter((snap) => snap.ratio >= smallestRatio && snap.ratio <= 100 - smallestRatio)
        .sort((a, b) => a.distance - b.distance)
        .map(({ ratio, crossing }) => ({ ratio, crossing }))[0]
}
