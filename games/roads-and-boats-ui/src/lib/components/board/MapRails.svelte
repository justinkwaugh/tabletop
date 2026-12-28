<script lang="ts">
    import type { Land, RailId } from '@tabletop/roads-and-boats'
    import { beside, railPoints, wayPath } from '$lib/map/ways.js'

    let { land, rails }: { land: Land; rails: readonly RailId[] } = $props()

    const tracks = $derived(rails.flatMap((rail) => railPoints(land, rail)))
</script>

{#if tracks.length > 0}
    <path class="bed" d={tracks.map(wayPath).join('')}></path>
    <path class="ties" d={tracks.map(wayPath).join('')}></path>
    <path
        class="rails"
        d={tracks
            .flatMap((points) => [beside(points, 9), beside(points, -9)].map(wayPath))
            .join('')}
    ></path>
{/if}

<style>
    path {
        fill: none;
        stroke-linejoin: round;
        stroke-linecap: round;
    }

    .bed {
        stroke: #1d1713;
        stroke-width: 40;
    }

    .ties {
        stroke: #8a6a4b;
        stroke-width: 32;
        stroke-linecap: butt;
        stroke-dasharray: 8 9;
    }

    .rails {
        stroke: #e6e2dc;
        stroke-width: 5;
    }
</style>
