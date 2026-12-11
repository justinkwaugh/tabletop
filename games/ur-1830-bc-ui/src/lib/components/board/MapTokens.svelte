<script lang="ts">
    import {
        WaterworkKind,
        ERA_DEFINITIONS,
        KINGDOMS,
        waterworkFigure,
        type UrGameState,
        type Waterwork
    } from '@tabletop/ur-1830-bc'
    import { pieceCentre as at } from '$lib/utils/hexGeometry.js'
    import { StateColor, StateInk } from '$lib/utils/palette.js'
    import WaterworkToken from './WaterworkToken.svelte'

    // The states' waterworks. The players' markers are the MarkersLayer's, the water on
    // irrigated land the WaterLayer's.
    let { gameState }: { gameState: UrGameState } = $props()

    // What a waterwork is, for its tooltip: whose, which era's, and what its figure means.
    function waterworkTitle(waterwork: Waterwork) {
        const owner = KINGDOMS[waterwork.kingdomId].name
        const era = ERA_DEFINITIONS[waterwork.era].name
        const figure = waterworkFigure(waterwork.era, waterwork.kind)
        if (waterwork.kind === WaterworkKind.Reservoir) {
            const capacity = figure === 'M' ? 'any amount of water' : `${figure} water`
            return `${owner} reservoir · era ${era}: passes on ${capacity} from the river`
        }
        const reach =
            figure === 'M' ? 'any number of canals' : `${figure} canal${figure === 1 ? '' : 's'}`
        return `${owner} pump · era ${era}: pumps water along ${reach}`
    }
</script>

<!-- Waterworks in their state's colour: reservoirs as basins in the middle of their river
     area, where the canals run in under the river; pumps as turning discs above the land's
     marker -->
{#each gameState.waterworks as waterwork (waterwork.hexId)}
    {@const centre = at(waterwork.hexId)}
    <WaterworkToken
        x={centre.x}
        y={waterwork.kind === WaterworkKind.Reservoir ? centre.y : centre.y - 22}
        kind={waterwork.kind}
        fill={StateColor[waterwork.kingdomId]}
        ink={StateInk[waterwork.kingdomId]}
        figure={waterworkFigure(waterwork.era, waterwork.kind)}
        title={waterworkTitle(waterwork)}
    />
{/each}
