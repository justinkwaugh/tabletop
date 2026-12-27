<script lang="ts">
    import {
        BuildingType,
        squareKey,
        type CityPlot,
        type HydratedAntiquityPlayerState
    } from '@tabletop/antiquity'
    import { SQUARE, outlineOf, pieceCells } from '$lib/city/pieceShape.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { city, player }: { city: CityPlot; player: HydratedAntiquityPlayerState } = $props()

    const session = getGameSession()
    const estate = $derived(player.cities)
    const side = $derived(city.size * SQUARE)
    const standing = $derived(estate.buildings.filter(({ cityId }) => cityId === city.id))
    const graves = $derived(estate.graves.filter(({ cityId }) => cityId === city.id))
</script>

<rect class="ground" width={side} height={side}></rect>
{#each standing as building (building.id)}
    <path
        class="building"
        class:house={building.type === BuildingType.House}
        d={outlineOf(pieceCells(building), 5)}
        fill={building.manned ? session.colorOf(player.playerId) : undefined}
        transform="translate({building.x * SQUARE} {building.y * SQUARE})"
    ></path>
{/each}
{#each graves as { cityId, x, y } (squareKey({ cityId, x, y }))}
    <rect
        class="grave"
        x={x * SQUARE + 12}
        y={y * SQUARE + 12}
        width={SQUARE - 24}
        height={SQUARE - 24}
    ></rect>
{/each}
<rect class="wall" width={side} height={side}></rect>

<style>
    .ground {
        fill: #d9c48d;
    }

    .building {
        stroke: #4a3820;
        stroke-width: 10;
    }

    .building:not([fill]) {
        fill: #a17f4b;
    }

    .building.house:not([fill]) {
        fill: #fbf4df;
    }

    .grave {
        fill: #17120d;
    }

    .wall {
        fill: none;
        stroke: #17120d;
        stroke-width: 16;
    }
</style>
