<script lang="ts">
    import { ripplePath } from '$lib/board/ripple.js'

    // Centred on the origin, for a drawing of any scale to place.
    let { width, height, bank }: { width: number; height: number; bank: number } = $props()
</script>

<rect x={-width / 2} y={-height / 2} {width} {height} rx="1.5" class="brick"></rect>
<rect
    x={-width / 2 + bank}
    y={-height / 2 + bank}
    width={width - 2 * bank}
    height={height - 2 * bank}
    rx="0.8"
    class="water"
></rect>
<path d={ripplePath(-width / 2 + 2 * bank, width / 2 - 2 * bank)} class="ripple"></path>

<style>
    .brick {
        fill: #8a5a49;
        stroke: #4d3027;
        stroke-width: 1;
    }

    .water {
        fill: #2b9bb3;
    }

    .ripple {
        fill: none;
        stroke: #9fe0e6;
        stroke-width: 1.4;
        stroke-linecap: round;
        opacity: 0.8;
    }
</style>
