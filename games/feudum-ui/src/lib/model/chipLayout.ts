import type { BoardChip } from './boardOffer.js'
import { ChipHeight, sizeOf } from './chipSize.js'
import { costCount } from './costTab.js'

export const ChipCharWidth = 13.5
export const ChipPieceSize = 24
export const ChipStepWidth = 18
export const ChipGap = 4
export const ChipPadding = 10

/** In chip units. */
export const ColumnGap = 8

export interface PlacedArt {
    readonly x: number
    readonly text?: string
}

export const LargeChipScale = 2

export function chipScale(chip: Pick<BoardChip, 'large' | 'size'>): number {
    const { unit } = sizeOf(chip)
    return chip.large ? Math.max(LargeChipScale, unit) : unit
}

export interface ChipLayout {
    readonly pieces: readonly PlacedArt[]
    /** On the board, after the chip's scale. */
    readonly width: number
    readonly height: number
    /** In the chip's own units, before its scale. */
    readonly innerWidth: number
    readonly scale: number
}

/** In chip units. */
export const HaulFan = { good: 21, step: 5, edge: 6, gap: 3 } as const
const CountedGap = 10
const HaulPadding = 8

export function fansGoods(chip: BoardChip): boolean {
    return (
        chip.haul === 'farm' &&
        sizeOf(chip).fanned === true &&
        chip.art?.some(({ kind }) => kind === 'total') === true
    )
}

function fannedPieces({ art = [] }: BoardChip): { pieces: PlacedArt[]; innerWidth: number } {
    const { good, step, edge, gap } = HaulFan
    const goods = art.filter(({ kind }) => kind === 'good').length
    const number = edge + good + (goods - 1) * step + gap
    const pieces = art.map((piece, index): PlacedArt =>
        piece.kind === 'total' ? { x: number, text: `${piece.count}` } : { x: edge + index * step }
    )
    const digits = Math.max(0, ...pieces.map(({ text = '' }) => text.length))
    return { pieces, innerWidth: number + digits * ChipCharWidth + edge }
}

export function chipLayout(chip: BoardChip): ChipLayout {
    const scale = chipScale(chip)
    const sized = (pieces: readonly PlacedArt[], innerWidth: number): ChipLayout => ({
        pieces,
        innerWidth,
        scale,
        width: innerWidth * scale,
        height: ChipHeight * scale
    })
    if (!chip.art) {
        return sized([], 20 + chip.label.length * ChipCharWidth)
    }
    const { fanned, gap = ChipGap, widest = Infinity } = sizeOf(chip)
    if (fansGoods(chip)) {
        const { pieces, innerWidth } = fannedPieces(chip)
        return sized(pieces, innerWidth)
    }
    const padding = chip.haul && fanned ? HaulPadding : ChipPadding
    const countedGap = chip.haul ? CountedGap : gap
    let x = padding
    let after = gap
    const pieces = chip.art.map((art): PlacedArt => {
        const at = x
        after = gap
        if (art.kind === 'step') {
            x += ChipStepWidth + gap
            return { x: at }
        }
        if (art.kind === 'total' || art.kind === 'word' || art.kind === 'bonus') {
            const text =
                art.kind === 'word'
                    ? art.word
                    : art.kind === 'bonus'
                      ? `+${art.count}`
                      : String(art.count)
            x += text.length * ChipCharWidth + gap
            return { x: at, text }
        }
        const count = 'count' in art ? art.count : undefined
        const text =
            chip.kind === 'cost' && count !== undefined ? costCount(count) : count?.toString()
        if (art.kind === 'badge' || text === undefined) {
            x += ChipPieceSize + gap
            return { x: at }
        }
        after = countedGap
        x += ChipPieceSize + gap + text.length * ChipCharWidth + after
        return { x: at, text }
    })
    const wide = x - after + padding
    const tight = Math.min(padding, Math.max(0, (wide - widest / scale) / 2))
    return sized(
        pieces.map((piece) => ({ ...piece, x: piece.x - tight })),
        wide - 2 * tight
    )
}
