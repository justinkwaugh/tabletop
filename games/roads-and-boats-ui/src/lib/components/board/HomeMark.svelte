<script lang="ts">
    import { DOOR, HOUSE } from '$lib/pieces/house.js'

    let { fill, x, y }: { fill: string; x: number; y: number } = $props()
</script>

<g transform="translate({x.toFixed(1)} {y.toFixed(1)}) scale(1.25)">
    <path class="side" transform="translate(4 5)" d={HOUSE} style:--fill={fill}></path>
    <path d={HOUSE} style:fill></path>
    <path class="door" d={DOOR}></path>
</g>

<style>
    path {
        stroke: #1d1713;
        stroke-width: 3;
        stroke-linejoin: round;
    }

    .side {
        fill: color-mix(in srgb, var(--fill) 58%, #1d1713);
    }

    .door {
        fill: #1d1713;
        stroke: none;
    }
</style>
