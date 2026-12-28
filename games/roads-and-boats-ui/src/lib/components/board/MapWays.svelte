<script lang="ts">
    import type { HydratedRoadsAndBoatsGameState, Land, LaneId } from '@tabletop/roads-and-boats'
    import {
        beside,
        bridgeEnds,
        bridgeSpan,
        carriesRoad,
        lanePoints,
        roadEnds,
        wayPath
    } from '$lib/map/ways.js'
    import type { Attachment } from 'svelte/attachments'
    import { bridgeKey } from '$lib/animators/boardChange.js'
    import BridgePlanks from './BridgePlanks.svelte'
    import MapRails from './MapRails.svelte'

    let {
        gameState,
        land,
        piece
    }: {
        gameState: HydratedRoadsAndBoatsGameState
        land: Land
        piece?: (key: string) => Attachment<SVGGElement>
    } = $props()

    const pointsOf = (id: LaneId) => lanePoints(land, land.lane(id))
    const over = $derived(
        gameState.bridges.filter((bridge) => carriesRoad(land, bridge, gameState.roads))
    )
    const roads = $derived(
        [...gameState.roads.map(pointsOf), ...over.map((bridge) => bridgeEnds(land, bridge))]
            .map(wayPath)
            .join('')
    )
    const nodes = $derived(roadEnds(land, gameState.roads))
</script>

<MapRails {land} rails={gameState.rails} />
{#if roads}
    <path class="casing" d={roads}></path>
    {#each nodes as { x, y } (`${x} ${y}`)}
        <circle class="node-casing" cx={x} cy={y} r="29"></circle>
    {/each}
    <path class="road" d={roads}></path>
    {#each nodes as { x, y } (`${x} ${y}`)}
        <circle class="node" cx={x} cy={y} r="22"></circle>
    {/each}
    <path class="middle" d={roads}></path>
{/if}
{#each gameState.bridges as bridge (bridge)}
    <g {@attach piece?.(bridgeKey(bridge))}>
        <BridgePlanks span={bridgeSpan(land, bridge)} />
    </g>
{/each}
{#each gameState.powerLines as id (id)}
    {@const wire = wayPath(beside(pointsOf(id), 27))}
    <path class="wire-edge" d={wire}></path>
    <path class="wire" d={wire}></path>
{/each}

<style>
    path {
        fill: none;
        stroke-linejoin: round;
        stroke-linecap: round;
    }

    .casing {
        stroke: #1d1713;
        stroke-width: 42;
    }

    .node-casing {
        fill: #1d1713;
    }

    .road {
        stroke: #f1e6cd;
        stroke-width: 28;
    }

    .node {
        fill: #f1e6cd;
    }

    .middle {
        stroke: #a8906a;
        stroke-width: 4;
        stroke-linecap: butt;
        stroke-dasharray: 14 12;
    }

    .wire-edge {
        stroke: #1d1713;
        stroke-width: 11;
    }

    .wire {
        stroke: #ffd23f;
        stroke-width: 5;
        stroke-linecap: butt;
        stroke-dasharray: 20 7;
    }
</style>
