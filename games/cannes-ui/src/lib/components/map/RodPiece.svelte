<script lang="ts">
    import type { Link } from '@tabletop/cannes'
    import { barOf } from '$lib/map/geometry.js'

    let { link, fill, raised = false }: { link: Link; fill: string; raised?: boolean } = $props()

    const LENGTH = 146
    const thick = $derived(raised ? 25 : 17)
    const { middle, angle } = $derived(barOf(link))
</script>

<g transform="translate({middle.x.toFixed(2)} {middle.y.toFixed(2)})">
    {#if !raised}
        <rect
            x={-LENGTH / 2}
            y={-thick / 2}
            width={LENGTH}
            height={thick}
            transform="translate(2 6) rotate({angle})"
            style:fill="color-mix(in srgb, {fill} 55%, black)"
        ></rect>
    {/if}
    <rect
        x={-LENGTH / 2}
        y={-thick / 2}
        width={LENGTH}
        height={thick}
        transform="rotate({angle})"
        style:fill
    ></rect>
</g>

<style>
    rect {
        stroke: #1c1712;
        stroke-width: 3;
        stroke-linejoin: round;
    }
</style>
