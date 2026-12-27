<script lang="ts">
    import { edgeSides, type Wall } from '@tabletop/roads-and-boats'
    import { edgeMiddle, sideAngle } from '$lib/map/geometry.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { wall }: { wall: Wall } = $props()

    const session = getGameSession()
    const LENGTH = 168
    const BRICKS = 8
    const JOINTS = Array.from({ length: BRICKS - 1 }, (_, index) => ({
        x: ((index + 1) * LENGTH) / BRICKS - LENGTH / 2,
        isTop: index % 2 === 1
    }))

    const middle = $derived(edgeMiddle(wall.edge))
    const angle = $derived(sideAngle(edgeSides(wall.edge)[0].side) + 90)
    const fill = $derived(wall.ownerId === undefined ? '#a59c90' : session.colorOf(wall.ownerId))
</script>

<g transform="translate({middle.x.toFixed(1)} {middle.y.toFixed(1)}) rotate({angle})">
    <rect class="edge" x={-LENGTH / 2} y="-15" width={LENGTH} height="30"></rect>
    <rect x={3 - LENGTH / 2} y="-12" width={LENGTH - 6} height="24" style:fill></rect>
    {#each JOINTS as { x, isTop } (x)}
        <rect class="joint" x={x - 1.5} y={isTop ? -12 : 0} width="3" height="12"></rect>
    {/each}
    <rect class="joint" x={3 - LENGTH / 2} y="-1.5" width={LENGTH - 6} height="3"></rect>
</g>
{#if wall.strength > 1 || wall.ownerId === undefined}
    <circle cx={middle.x} cy={middle.y} r="29" style:fill></circle>
    <text x={middle.x} y={middle.y + 17}>{wall.strength}</text>
{/if}

<style>
    .edge {
        fill: #1d1713;
    }

    .joint {
        fill: #1d1713;
        fill-opacity: 0.6;
    }

    circle {
        stroke: #1d1713;
        stroke-width: 6;
    }

    text {
        font: 900 47px/1 var(--rb-cut);
        text-anchor: middle;
        fill: #fff;
        stroke: #1d1713;
        stroke-width: 9;
        stroke-linejoin: round;
        paint-order: stroke;
    }
</style>
