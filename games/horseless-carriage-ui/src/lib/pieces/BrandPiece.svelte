<script lang="ts">
    import { BRAND_SHAPES } from '$lib/images/shapes.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // The wooden piece of a player's company about its middle, seen a little from above.
    let {
        playerId,
        size,
        x = 0,
        y = 0,
        lit = false,
        line = 15
    }: {
        playerId: string
        size: number
        x?: number
        y?: number
        lit?: boolean
        line?: number
    } = $props()
    const session = getGameSession()
    const shape = $derived(BRAND_SHAPES[session.brandOf(playerId)])
    const color = $derived(session.colorOf(playerId))
</script>

<g stroke-width={line} transform="translate({x} {y}) scale({size / 100}) translate(-52 -55)">
    {#if lit}<path class="light" d={shape} transform="translate(2 5)"></path>{/if}
    <path class="side" d={shape} transform="translate(4 10)" style:--color={color}></path>
    <path d={shape} fill={color}></path>
</g>

<style>
    path {
        stroke: var(--hc-ink);
        stroke-linejoin: round;
        paint-order: stroke;
    }

    .light {
        fill: var(--hc-cream);
        stroke: var(--hc-cream);
        stroke-width: 38;
    }

    .side {
        fill: color-mix(in srgb, var(--color) 60%, var(--hc-ink));
    }
</style>
