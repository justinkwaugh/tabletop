<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { woodOutline, type WoodShape } from '$lib/utils/woodShapes.js'

    /** The light comes from above, whichever way the board lies. */
    let {
        shape,
        radius,
        depth,
        paint,
        shadow = true,
        children
    }: {
        shape: WoodShape
        radius: number
        depth: number
        paint: SeatPaint
        shadow?: boolean
        children?: Snippet
    } = $props()

    let outline = $derived(woodOutline(shape, radius, depth))
    let grain = $derived(
        [-0.42, -0.02, 0.38].map(
            (down) =>
                `M${-radius * 0.72} ${radius * down} q${radius * 0.36} ${-radius * 0.12} ${radius * 0.72} 0 t${radius * 0.72} 0`
        )
    )
</script>

<g transform="translate(0 {-depth / 2})">
    {#if shadow}
        <path
            d={outline.face}
            transform="translate(1 {depth + 1.5})"
            fill="var(--feudum-halo)"
            fill-opacity="0.4"
            data-piece-shadow
        ></path>
    {/if}
    <path d={outline.side} fill={paint.fill}></path>
    <path d={outline.side} fill="var(--feudum-halo)" fill-opacity="0.42"></path>
    <path d={outline.face} fill={paint.fill} data-piece-face data-piece-outline></path>
    {#if shape !== 'disc'}
        {#each grain as line (line)}
            <path d={line} fill="none" stroke="var(--feudum-halo)" stroke-opacity="0.12"></path>
        {/each}
    {/if}
    <path
        d={outline.light}
        fill="none"
        stroke="var(--feudum-parchment)"
        stroke-opacity="0.4"
        stroke-linejoin="round"
    ></path>
    {@render children?.()}
</g>
