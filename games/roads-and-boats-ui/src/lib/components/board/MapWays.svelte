<script lang="ts">
    import type { HydratedRoadsAndBoatsGameState, Land, LaneId } from '@tabletop/roads-and-boats'
    import {
        beside,
        bridgeEnds,
        bridgeSpan,
        carriesRoad,
        lanePoints,
        railPoints,
        roadEnds,
        wayPath
    } from '$lib/map/ways.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { bridgeKey } from '$lib/animators/boardChange.js'
    import BridgePlanks from './BridgePlanks.svelte'

    let { gameState, land }: { gameState: HydratedRoadsAndBoatsGameState; land: Land } = $props()
    const { animator } = getGameSession()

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
    const rails = $derived(gameState.rails.flatMap((rail) => railPoints(land, rail)))
</script>

{#if rails.length > 0}
    <path class="bed" d={rails.map(wayPath).join('')}></path>
    <path class="ties" d={rails.map(wayPath).join('')}></path>
    <path
        class="rails"
        d={rails.flatMap((points) => [beside(points, 9), beside(points, -9)].map(wayPath)).join('')}
    ></path>
{/if}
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
    <g {@attach animator.piece(bridgeKey(bridge))}>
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
