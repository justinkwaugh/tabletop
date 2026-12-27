import type { Level } from '@tabletop/mexica'
import {
    blockFaces,
    pipEllipses,
    riseOf,
    type Block,
    DESIGN,
    shrineBlocks,
    stairBlocks,
    stairParts,
    TEMPLE,
    type TempleDesign,
    tierBlocks,
    topHalf
} from './templeShape.js'
import type { Box } from './view.js'

export const TEMPLE_TINT = 0.6

// A temple's owner shows as their colour washed over its stone: the union of every block's
// outline seen from the view, each rounded as the stone is. The stair's outline, from the top
// tier's front edge to its foot, and the front edges of its treads let it be picked out.
export type OwnerMark = {
    path: string
    stair: string
    treads: string
    shadedTiers: ShadedTier[]
    ledges: string
    pips: PipHollow[]
}

export type ShadedTier = { face: string; shade: number }

export type PipHollow = { hole: Box; floor: Box; lip: string }

const TIER_SHADE_STEP = 0.07
const LEDGE_STAIR_CLEARANCE = 1.4

function roundedUnion(outlines: readonly { box: Box; round: number }[]): string {
    return outlines
        .map(({ box, round }) => {
            const r = Math.min(round, box.width / 2, box.height / 2)
            const { x, y, width, height } = box
            return (
                `M${x + r} ${y}h${width - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${height - 2 * r}` +
                `a${r} ${r} 0 0 1 ${-r} ${r}h${-(width - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}` +
                `v${-(height - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`
            )
        })
        .join('')
}

function hull(boxes: readonly Box[]): Box {
    const x = Math.min(...boxes.map((box) => box.x))
    const y = Math.min(...boxes.map((box) => box.y))
    const right = Math.max(...boxes.map((box) => box.x + box.width))
    const bottom = Math.max(...boxes.map((box) => box.y + box.height))
    return { x, y, width: right - x, height: bottom - y }
}

function outline(tilt: number) {
    return ({ block, round }: { block: Block; round: number }) => {
        const { top, front } = blockFaces(block, tilt)
        return { box: { ...top, height: front.y + front.height - top.y }, round }
    }
}

function rect(x0: number, x1: number, y0: number, y1: number): string {
    return x1 > x0 && y1 > y0 ? `M${x0} ${y0}H${x1}V${y1}H${x0}Z` : ''
}

function frontFace(block: Block, tilt: number, round: number): string {
    const { front } = blockFaces(block, tilt)
    const r = Math.min(round, front.width / 2, front.height)
    const { x, y, width, height } = front
    return (
        `M${x} ${y}H${x + width}V${y + height - r}a${r} ${r} 0 0 1 ${-r} ${r}` +
        `H${x + r}a${r} ${r} 0 0 1 ${-r} ${-r}Z`
    )
}

function shadedTiers(level: Level, tilt: number, design: TempleDesign): ShadedTier[] {
    return tierBlocks(level, design)
        .slice(0, -1)
        .map((tier, index) => ({
            face: frontFace(tier, tilt, TEMPLE.round),
            shade: (level - 1 - index) * TIER_SHADE_STEP
        }))
}

function ledges(level: Level, tilt: number, design: TempleDesign): string {
    const rise = riseOf(tilt)
    const tiers = tierBlocks(level, design)
    const stair = TEMPLE.stairHalf + LEDGE_STAIR_CLEARANCE
    return tiers
        .slice(0, -1)
        .map((tier, index) => {
            const above = tiers[index + 1]
            const y = (depth: number) => depth * tilt - tier.z1 * rise
            return [
                rect(tier.x0, tier.x1, y(tier.y0), y(above.y0)),
                rect(tier.x0, above.x0, y(above.y0), y(above.y1)),
                rect(above.x1, tier.x1, y(above.y0), y(above.y1)),
                rect(tier.x0, -stair, y(above.y1), y(tier.y1)),
                rect(stair, tier.x1, y(above.y1), y(tier.y1))
            ].join('')
        })
        .join('')
}

function pipHollow(hole: Box): PipHollow {
    const rx = hole.width / 2
    const ry = hole.height / 2
    const cx = hole.x + rx
    const cy = hole.y + ry
    const floor = { rx: rx * 0.7, ry: ry * 0.5, cy: cy + ry * 0.42 }
    return {
        hole,
        floor: {
            x: cx - floor.rx,
            y: floor.cy - floor.ry,
            width: floor.rx * 2,
            height: floor.ry * 2
        },
        lip: `M${cx - rx} ${cy}A${rx} ${ry} 0 0 0 ${cx + rx} ${cy}`
    }
}

export function ownerMark(level: Level, tilt: number, design: TempleDesign = DESIGN): OwnerMark {
    const rounded = (round: number) => (block: Block) => ({ block, round })
    const outlines = [
        ...tierBlocks(level, design).map(rounded(TEMPLE.round)),
        ...stairBlocks(level, design).map(rounded(TEMPLE.stairRound)),
        ...shrineBlocks(level, design).map(rounded(0.6))
    ].map(outline(tilt))
    const front = topHalf(level)
    const stair = hull(
        stairBlocks(level, design)
            .map((block) => ({ block: { ...block, y0: Math.max(block.y0, front) }, round: 0 }))
            .map(outline(tilt))
            .map(({ box }) => box)
    )
    const rise = riseOf(tilt)
    const treads = stairParts(level, design)
        .steps.map((step) => {
            const y = step.y1 * tilt - step.z1 * rise
            return `M${step.x0 + 0.3} ${y}H${step.x1 - 0.3}`
        })
        .join('')
    return {
        path: roundedUnion(outlines),
        stair: roundedUnion([{ box: stair, round: 0.8 }]),
        treads,
        shadedTiers: shadedTiers(level, tilt, design),
        ledges: ledges(level, tilt, design),
        pips: pipEllipses(level, tilt, design).map(pipHollow)
    }
}

const MARKS = new Map<string, OwnerMark>()

export function templeMark(level: Level, tilt: number): OwnerMark {
    const key = `${level}-${tilt}`
    let mark = MARKS.get(key)
    if (mark === undefined) {
        mark = ownerMark(level, tilt)
        MARKS.set(key, mark)
    }
    return mark
}
