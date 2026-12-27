<script lang="ts">
    let { fill, x, y }: { fill: string; x: number; y: number } = $props()
    const HOUSE = 'M-24 24V-4L0 -26L24 -4V24Z'
</script>

<g transform="translate({x.toFixed(1)} {y.toFixed(1)}) scale(1.25)">
    <path class="side" transform="translate(4 5)" d={HOUSE} style:--fill={fill}></path>
    <path d={HOUSE} style:fill></path>
    <path class="door" d="M-7 24V6H7V24Z"></path>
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
