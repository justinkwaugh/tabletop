<script lang="ts">
    import { clockHands } from '$lib/pieces/clockHands.js'

    const RADIUS = 10.3
</script>

<circle r={RADIUS}></circle>
<path d={clockHands(RADIUS)}></path>

<style>
    circle,
    path {
        fill: #fff;
        stroke: #1d1713;
        stroke-linecap: round;
        stroke-linejoin: round;
        stroke-width: 2.4;
    }

    path {
        fill: none;
    }
</style>
