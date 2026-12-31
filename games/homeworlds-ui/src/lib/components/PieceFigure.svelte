<script lang="ts">
    import { pieceColor, pieceSize } from '@tabletop/homeworlds'
    import type { PyramidPose } from '$lib/board/pyramid.js'
    import { FIGURE_VIEW, figureBounds } from '$lib/board/figure.js'
    import Pyramid from './Pyramid.svelte'

    // Pyramids drawn off the board as they stand on it: a homeworld's stars stacked, a ship lying
    // and pointing right. `unit` is screen pixels per table unit, the same for every figure so
    // sizes compare.
    let {
        pieces,
        unit,
        label
    }: {
        pieces: { piece: number; pose: PyramidPose; x?: number }[]
        unit: number
        label: string
    } = $props()

    const view = FIGURE_VIEW
    const placed = $derived(
        pieces.map(({ piece, pose, x = 0 }) => ({
            piece,
            pose,
            x,
            color: pieceColor(piece),
            size: pieceSize(piece)
        }))
    )
    const bounds = $derived(figureBounds(placed))
    // A homeworld's top star, nested on the one under it at its spot.
    const nestedOn = (index: number) => {
        const figure = placed[index]
        if (figure?.pose.kind !== 'star' || figure.pose.lift === 0) return undefined
        return placed.find(
            (other, at) => at < index && other.x === figure.x && other.pose.kind === 'star'
        )
    }
</script>

<svg
    class="piece-figure"
    viewBox="{bounds.left} {bounds.top} {bounds.width} {bounds.height}"
    width={bounds.width * unit}
    height={bounds.height * unit}
    role="img"
    aria-label={label}
>
    {#each placed as figure, index (figure.piece)}
        <g transform="translate({figure.x} 0)">
            <Pyramid
                color={figure.color}
                size={figure.size}
                pose={figure.pose}
                {view}
                below={nestedOn(index)}
            />
        </g>
    {/each}
</svg>

<style>
    .piece-figure {
        display: block;
        overflow: visible;
    }
</style>
