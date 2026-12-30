<script lang="ts">
    import type { Link } from '@tabletop/cannes'
    import cigar from '$lib/images/cigar.webp'
    import { barOf } from '$lib/map/geometry.js'

    let { link }: { link: Link } = $props()

    const LENGTH = 152
    const HEIGHT = 29
    const { middle, angle } = $derived(barOf(link))
</script>

<g transform="translate({middle.x.toFixed(2)} {middle.y.toFixed(2)})">
    <rect
        x={-LENGTH / 2 + 3}
        y={-HEIGHT / 2 + 2}
        width={LENGTH - 6}
        height={HEIGHT - 4}
        rx="12"
        transform="translate(2 5) rotate({angle})"
    ></rect>
    <image
        href={cigar}
        x={-LENGTH / 2}
        y={-HEIGHT / 2}
        width={LENGTH}
        height={HEIGHT}
        preserveAspectRatio="none"
        transform="rotate({angle})"
    ></image>
</g>

<style>
    rect {
        fill: #2a120a;
    }
</style>
