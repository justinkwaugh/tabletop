import type { Color, Point } from '@tabletop/common'
import { Facing, type PyramidSize, type Space } from '@tabletop/card-territory'
import { cardFootprint, type CardLayout, liesAcross, planCentre, tableFacing } from './geometry.js'
import { poseOfFacing } from './poses.js'
import { PYRAMID_BASE, shipFootprint, type PyramidColor, type PyramidPose } from './pyramid.js'
import { type Footprint, GROWN, hiddenMost, type KeepOff, slotOffsetsNear } from './slots.js'
import { onTable, type BoardView } from './view.js'

// A pyramid as the board knows it: oriented, or always upright where a title's pyramids never
// lie down.
export type BoardPyramid = { id: number; x: number; y: number; facing?: Facing }

export type PlacedPiece<P extends BoardPyramid = BoardPyramid> = {
    pyramid: P
    // Where it stands on screen, and how far away on the table, for drawing far ones first.
    at: Point
    depth: number
    color: PyramidColor
    pose: PyramidPose
}

export function spaceKey(space: Space): string {
    return `${space.x},${space.y}`
}

export function screenCentre(layout: CardLayout, view: BoardView, space: Space): Point {
    const plan = planCentre(layout, space)
    return onTable(view, plan.x, plan.y)
}

// The upright card drawn at a space, and the turn that lays it across the weave.
export function cardBox(layout: CardLayout, space: Space) {
    const { short, long } = layout.shape
    return { width: short, height: long, turn: liesAcross(layout, space) ? -90 : 0 }
}

export function asPyramidColor(color: Color): PyramidColor {
    switch (color) {
        case 'red':
        case 'yellow':
        case 'green':
        case 'blue':
        case 'purple':
        case 'black':
            return color
        default:
            throw Error(`No pyramids come in ${color}`)
    }
}

// The room a pyramid takes on the table, drawn `scale` times its size: the box round a standing
// one's base, turned as it stands; a lying one's length and width.
export function footprintOf(
    size: PyramidSize,
    pose: PyramidPose | undefined,
    scale: number
): Footprint {
    if (pose?.kind === 'ship') {
        const { across, deep } = shipFootprint(size, pose.heading)
        return { across: across * scale, deep: deep * scale }
    }
    // The square base turned as it stands reaches its side times |cos| + |sin| of its turn.
    const yaw = pose?.kind === 'star' ? pose.yaw : 0
    const side = PYRAMID_BASE[size] * (Math.abs(Math.cos(yaw)) + Math.abs(Math.sin(yaw))) * scale
    return { across: side, deep: side }
}

// Where each space's pyramids were last laid out, so a change to a space leaves them about where
// they stood (slotOffsetsNear) rather than laying it out afresh. A board shown records its
// layouts (`learn`); one only looked at, such as one from before a turn or a move's stop, reads
// them without changing what is kept. A position shown again, by Undo or in History View, is
// laid out as it was. Kept by the session for the visit only: each viewer's layouts follow what
// they have watched, and a reload lays crowded cards out afresh.
export class LayoutMemory {
    // By what a space was laid out from (its setting's hash), its offsets.
    private readonly bySetting = new Map<string, Point[]>()
    // By space and the card's shape, the setting it was last laid out from, and where each of its
    // pyramids stood and the room it took.
    private readonly lastOn = new Map<string, { setting: string; at: Map<number, Stood> }>()

    offsets(
        space: string,
        ids: readonly number[],
        card: Footprint,
        pieces: readonly Footprint[],
        keepOff: KeepOff,
        learn: boolean
    ): Point[] {
        const setting = hashOf(
            JSON.stringify([
                space,
                ids,
                card.across,
                card.deep,
                pieces.map((piece) => [piece.across, piece.deep]),
                keepOff
            ])
        )
        const on = `${space}|${card.across}|${card.deep}`
        const known = this.bySetting.get(setting)
        if (known) {
            if (learn) this.learned(on, setting, ids, pieces, known)
            return known
        }
        const last = this.lastOn.get(on)?.at
        // A pyramid new to the space in place of one gone from it, as one grown, shrunk or
        // replaced is, starts where that one stood.
        const gone = last ? [...last.keys()].filter((id) => !ids.includes(id)) : []
        const come = last ? ids.filter((id) => !last.has(id)) : []
        // As many come as gone: each is one grown, shrunk or replaced where it stood.
        const replacing = come.length > 0 && come.length === gone.length
        const previous = ids.map((id) => {
            const stood = last?.get(id)
            if (stood) return stood
            const replaced = gone.shift()
            return replaced === undefined ? undefined : last?.get(replaced)
        })
        const offsets =
            (replacing ? stayPut(pieces, keepOff, previous) : undefined) ??
            slotOffsetsNear(
                card,
                pieces,
                keepOff,
                previous.map((stood) => stood?.at),
                replacing ? GROWN : undefined
            )
        if (learn) {
            if (this.bySetting.size >= MOST_KEPT) this.bySetting.clear()
            this.bySetting.set(setting, offsets)
            this.learned(on, setting, ids, pieces, offsets)
        }
        return offsets
    }

    private learned(
        on: string,
        setting: string,
        ids: readonly number[],
        pieces: readonly Footprint[],
        offsets: readonly Point[]
    ) {
        const stood = ids.map((id, index): [number, Stood] => [
            id,
            { at: offsets[index] ?? { x: 0, y: 0 }, room: pieces[index] ?? { across: 0, deep: 0 } }
        ])
        this.lastOn.set(on, { setting, at: new Map(stood) })
    }
}
type Stood = { at: Point; room: Footprint }

// A card's pyramids where they stood, when each still fits there: one shrunk, or replaced by one no
// larger, needs no other place, so nothing moves, unless one before it would now hide most of it.
function stayPut(
    pieces: readonly Footprint[],
    keepOff: KeepOff,
    previous: readonly (Stood | undefined)[]
): Point[] | undefined {
    const offsets = pieces.flatMap(({ across, deep }, index) => {
        const stood = previous[index]
        const fits = stood && across <= stood.room.across + 0.01 && deep <= stood.room.deep + 0.01
        return fits ? [stood.at] : []
    })
    if (offsets.length < pieces.length) return undefined
    return hiddenMost(pieces, keepOff, offsets) > MOST_HIDDEN ? undefined : offsets
}
// How much of a pyramid another may hide before it is worth moving.
const MOST_HIDDEN = 0.4
// Layouts kept: enough for a long game's worth of positions.
const MOST_KEPT = 4000

// A short hash of a space's setting (53 bits, cyrb53), as kept.
function hashOf(text: string): string {
    let h1 = 0xdeadbeef
    let h2 = 0x41c6ce57
    for (let index = 0; index < text.length; index++) {
        const code = text.charCodeAt(index)
        h1 = Math.imul(h1 ^ code, 2654435761)
        h2 = Math.imul(h2 ^ code, 1597334677)
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

// Whether a board's layouts are kept by `memory`, or only read.
export type Remembered = { memory: LayoutMemory; learn: boolean }

// What a title tells the board about its pyramids and cards: each pyramid's colour and size,
// and what pyramids keep off on the card at a space (its name, its coins), if any.
export type PlacementRules = {
    colorOf: (pieceId: number) => PyramidColor
    sizeOf: (pieceId: number) => PyramidSize
    keepOffOn?: (space: Space, card: Footprint) => Omit<KeepOff, 'rises' | 'tips'> | undefined
}

// Every pyramid where the board draws it, far ones first.
export function placeOnBoard<P extends BoardPyramid>(
    pyramids: readonly P[],
    rules: PlacementRules,
    layout: CardLayout,
    view: BoardView,
    remembered?: Remembered
): PlacedPiece<P>[] {
    const memory = remembered?.memory ?? new LayoutMemory()
    const bySpace = new Map<string, P[]>()
    for (const pyramid of pyramids) {
        const key = spaceKey(pyramid)
        bySpace.set(key, [...(bySpace.get(key) ?? []), pyramid])
    }
    const placed: PlacedPiece<P>[] = []
    for (const group of bySpace.values()) {
        const first = group[0]
        if (!first) continue
        const poses = group.map((pyramid) =>
            poseOfFacing(tableFacing(layout, pyramid.facing ?? Facing.Up))
        )
        const card = cardFootprint(layout, first)
        // A pyramid standing rises well past its foot on the tilted table; one lying on its side,
        // little.
        const rises = poses.map((pose) => (view.flat ? 0 : pose.kind === 'star' ? 1.3 : 0.45))
        const tips = poses.map((pose) =>
            pose.kind === 'ship'
                ? { x: Math.sin(pose.heading), y: Math.cos(pose.heading) }
                : undefined
        )
        const keepOff: KeepOff = { ...(rules.keepOffOn?.(first, card) ?? {}), rises, tips }
        const offsets = memory.offsets(
            spaceKey(first),
            group.map((pyramid) => pyramid.id),
            card,
            group.map((pyramid, index) =>
                footprintOf(rules.sizeOf(pyramid.id), poses[index], layout.pieceScale)
            ),
            keepOff,
            remembered?.learn ?? false
        )
        const centre = planCentre(layout, first)
        group.forEach((pyramid, index) => {
            const offset = offsets[index] ?? { x: 0, y: 0 }
            const plan = { x: centre.x + offset.x, y: centre.y + offset.y }
            placed.push({
                pyramid,
                at: onTable(view, plan.x, plan.y),
                depth: plan.y,
                color: rules.colorOf(pyramid.id),
                pose: poses[index] ?? poseOfFacing(Facing.Up)
            })
        })
    }
    return placed.toSorted((a, b) => b.depth - a.depth || a.at.x - b.at.x)
}
