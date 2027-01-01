<script lang="ts">
    import { CountChipHeight, CountChipRim, countChipWidth } from '$lib/utils/boardGeometry.js'
    import { rectD } from '$lib/utils/veilShapes.js'
    import PieceVeil from './PieceVeil.svelte'

    let {
        count,
        x = 0,
        y = 0,
        dim = false
    }: {
        count: string | number
        x?: number
        y?: number
        dim?: boolean
    } = $props()

    let width = $derived(countChipWidth(count))
</script>

<g transform="translate({x} {y})" role="img" aria-label="count {count}">
    <rect
        x={-width / 2}
        y={-CountChipHeight / 2}
        {width}
        height={CountChipHeight}
        rx={CountChipHeight / 2}
        fill="var(--feudum-surface-raised)"
        stroke="var(--feudum-halo)"
        stroke-width={CountChipRim}
    ></rect>
    <text y="5" text-anchor="middle" font-size="14" font-weight="700" fill="var(--feudum-text)"
        >{count}</text
    >
    {#if dim}
        <PieceVeil
            shape={rectD(
                { x: -width / 2, y: -CountChipHeight / 2, width, height: CountChipHeight },
                CountChipHeight / 2
            )}
        />
    {/if}
</g>
