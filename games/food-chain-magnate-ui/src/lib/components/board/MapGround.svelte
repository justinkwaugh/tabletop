<svelte:options namespace="svg" />

<script lang="ts">
    import type { Point } from '@tabletop/common'
    import { Axis, cellKey } from '@tabletop/food-chain-magnate'
    import { DRINK_SOURCE_ART, PARK_ART } from '$lib/utils/art.js'
    import { GOOD_COLORS, SQUARE, corner } from '$lib/utils/geometry.js'
    import type { Ground } from '$lib/utils/mapTiles.js'

    // The printed ground of the map or of one tile: lots, roads with their lanes, parks, bridges
    // and the drinks. parkArt holds the top left square of every printed park.
    let { ground, parkArt }: { ground: Ground; parkArt: readonly Point[] } = $props()
</script>

{#each ground.lots as cell (cellKey(cell))}
    <rect
        x={cell.x * SQUARE + 0.5}
        y={cell.y * SQUARE + 0.5}
        width={SQUARE - 1}
        height={SQUARE - 1}
        class="fc-map-lot"
    ></rect>
{/each}
{#each ground.roads as cell (cellKey(cell))}
    <rect x={cell.x * SQUARE} y={cell.y * SQUARE} width={SQUARE} height={SQUARE} class="fc-map-road"
    ></rect>
{/each}
{#each ground.parks as cell (cellKey(cell))}
    <rect x={cell.x * SQUARE} y={cell.y * SQUARE} width={SQUARE} height={SQUARE} class="park"
    ></rect>
{/each}
{#each parkArt as cell (cellKey(cell))}
    <image
        href={PARK_ART}
        x={cell.x * SQUARE}
        y={cell.y * SQUARE}
        width={SQUARE * 2}
        height={SQUARE * 2}
        preserveAspectRatio="none"
    ></image>
    <rect
        x={cell.x * SQUARE}
        y={cell.y * SQUARE}
        width={SQUARE * 2}
        height={SQUARE * 2}
        class="fc-piece-edge"
    ></rect>
{/each}
<path d={ground.lines.join('')} class="fc-map-lane"></path>
{#each ground.bridges as bridge (cellKey(bridge.cell))}
    {@const at = corner(bridge.cell)}
    {@const row = bridge.axis === Axis.Row}
    <g transform="translate({at.x} {at.y}){row ? '' : ` rotate(90 ${SQUARE / 2} ${SQUARE / 2})`}">
        <rect x="-3" y="2" width={SQUARE + 6} height={SQUARE - 4} class="deck"></rect>
        <path
            d="M-9 -4L-3 2H{SQUARE + 3}L{SQUARE + 9} -4M-9 {SQUARE + 4}L-3 {SQUARE - 2}H{SQUARE +
                3}L{SQUARE + 9} {SQUARE + 4}"
            class="rail"
        ></path>
        <path d="M-3 {SQUARE / 2}H{SQUARE + 3}" class="fc-map-lane over"></path>
    </g>
{/each}
{#each ground.drinks as drink (cellKey(drink.cell))}
    {@const at = corner(drink.cell)}
    {@const art = DRINK_SOURCE_ART[drink.good]}
    <rect x={at.x} y={at.y} width={SQUARE} height={SQUARE} fill={GOOD_COLORS[drink.good]}></rect>
    {#if art}
        <image href={art} x={at.x} y={at.y} width={SQUARE} height={SQUARE}></image>
    {/if}
    <rect x={at.x} y={at.y} width={SQUARE} height={SQUARE} class="source"></rect>
{/each}

<style>
    .park {
        fill: #5f9a55;
        stroke: #5f9a55;
        stroke-width: 0.6;
    }
    .deck {
        fill: #9da2a3;
    }
    .rail {
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 2.4;
    }
    .over {
        stroke-dashoffset: 5;
    }
    .source {
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 1.4;
    }
</style>
