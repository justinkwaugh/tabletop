<script lang="ts">
    import type { HouseColor } from '@tabletop/streetcar-suburb'
    import { COLOR_NAMES, PIECE_COLORS } from '$lib/board/palette.js'

    // A house, or a building of `height` cubes, small enough to stand in a line of text.
    let {
        color,
        height,
        size = 16
    }: { color: HouseColor; height?: number; size?: number } = $props()

    const piece = $derived(PIECE_COLORS[color])
    const label = $derived(
        height === undefined
            ? `${COLOR_NAMES[color]} house`
            : `${height} ${COLOR_NAMES[color]} cube${height === 1 ? '' : 's'}`
    )
</script>

{#if height === undefined}
    <svg class="glyph" width={size} height={size} viewBox="0 0 16 16" role="img" aria-label={label}>
        <path
            d="M2.5 8.2 L8 2.8 L13.5 8.2 L12.2 8.2 L12.2 13.6 L3.8 13.6 L3.8 8.2 Z"
            fill={piece.fill}
            stroke={piece.edge}
            stroke-width="1.2"
            stroke-linejoin="round"
        ></path>
    </svg>
{:else}
    <svg
        class="glyph"
        width={size * 0.62}
        height={size}
        viewBox="0 0 10 16"
        role="img"
        aria-label={label}
    >
        {#each Array.from({ length: height }, (_, k) => k) as level (level)}
            <rect
                x="1.2"
                y={14.6 - (level + 1) * 4.4}
                width="7.6"
                height="4"
                fill={piece.fill}
                stroke={piece.edge}
                stroke-width="1"
            ></rect>
        {/each}
    </svg>
{/if}

<style>
    .glyph {
        display: inline-block;
        vertical-align: -3px;
        overflow: visible;
    }
</style>
