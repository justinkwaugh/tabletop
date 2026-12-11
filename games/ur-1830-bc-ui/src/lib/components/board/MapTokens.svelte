<script lang="ts">
    import type { Color } from '@tabletop/common'
    import {
        HEX_IDS,
        PRINTED_CANALS,
        ROW_COUNT,
        WaterworkKind,
        canalEnds,
        hex,
        waterworkFigure,
        type UrGameState
    } from '@tabletop/ur-1830-bc'
    import { hexCentre } from '$lib/utils/hexGeometry.js'
    import { KingdomColor, KingdomInk } from '$lib/utils/palette.js'
    import OwnershipMarker from './OwnershipMarker.svelte'

    // What stands on the land, in either hand of the printed board: canals, cities, the water
    // on irrigated land, the states' waterworks and the players' markers.
    let {
        gameState,
        colorOf,
        city,
        canalInk,
        canalCore,
        flatRim = false,
        lowered = new Set()
    }: {
        gameState: UrGameState
        colorOf: (playerId: string) => Color | undefined
        // The id of the city symbol the map defines.
        city: string
        canalInk: string
        // A lighter middle, drawing canals as edged sticks; without it they are solid lines.
        canalCore?: string
        // The map is cut flat across the top and bottom rows: their pieces sit a little in from
        // the cut.
        flatRim?: boolean
        // Areas with a name across their middle: their markers sit a little lower, clear of it.
        lowered?: Set<string>
    } = $props()

    const RIM_NUDGE = 12
    function at(hexId: string) {
        const centre = hexCentre(hexId)
        if (!flatRim) return centre
        const { row } = hex(hexId)
        const dy = row === 0 ? RIM_NUDGE : row === ROW_COUNT - 1 ? -RIM_NUDGE : 0
        return { x: centre.x, y: centre.y + dy }
    }

    const canals = $derived(
        [...PRINTED_CANALS, ...gameState.canals].map((id) => {
            const [a, b] = canalEnds(id).map(hexCentre)
            return { id, a, b }
        })
    )

    const irrigated = $derived(new Set(gameState.rain?.irrigated.map((entry) => entry.hexId) ?? []))
</script>

<!-- Canals: the board's own, and the sticks the crews have laid -->
<g stroke-linecap="round">
    {#each canals as canal (canal.id)}
        <line
            x1={canal.a.x}
            y1={canal.a.y}
            x2={canal.b.x}
            y2={canal.b.y}
            stroke={canalInk}
            stroke-width={canalCore ? 8 : 7}
        ></line>
    {/each}
    {#if canalCore}
        {#each canals as canal (canal.id)}
            <line
                x1={canal.a.x}
                y1={canal.a.y}
                x2={canal.b.x}
                y2={canal.b.y}
                stroke={canalCore}
                stroke-width="4"
            ></line>
        {/each}
    {/if}
</g>

<!-- Cities -->
{#each HEX_IDS.filter((hexId) => hex(hexId).city) as hexId (hexId)}
    {@const centre = at(hexId)}
    <use href="#{city}" x={centre.x - 24} y={centre.y - 44} width="48" height="48"></use>
{/each}

<!-- Water discs on irrigated land -->
{#each [...irrigated] as hexId (hexId)}
    {@const centre = at(hexId)}
    <circle
        cx={centre.x + 30}
        cy={centre.y - 16}
        r="11"
        fill="#3d63b8"
        stroke="#22356f"
        stroke-width="2"
    ></circle>
{/each}

<!-- Waterworks: square tokens in the state's colour with their figure -->
{#each gameState.waterworks as waterwork (waterwork.hexId)}
    {@const centre = at(waterwork.hexId)}
    {@const x = centre.x - 18}
    {@const y = centre.y - 40}
    <g>
        <rect
            {x}
            {y}
            width="36"
            height="36"
            rx="2"
            fill={KingdomColor[waterwork.kingdomId]}
            stroke="#2b2420"
            stroke-width="1.6"
        ></rect>
        {#if waterwork.kind === WaterworkKind.Reservoir}
            <rect
                x={x + 5}
                y={y + 5}
                width="26"
                height="26"
                fill="none"
                stroke={KingdomInk[waterwork.kingdomId]}
                stroke-width="1.4"
                opacity="0.7"
            ></rect>
        {:else}
            <path
                d="M{x + 5},{y + 31} L{x + 18},{y + 6} L{x + 31},{y + 31}"
                fill="none"
                stroke={KingdomInk[waterwork.kingdomId]}
                stroke-width="1.4"
                opacity="0.7"
            ></path>
        {/if}
        <text
            x={centre.x}
            y={y + 26}
            text-anchor="middle"
            class="figure"
            fill={KingdomInk[waterwork.kingdomId]}
            >{waterworkFigure(waterwork.era, waterwork.kind)}</text
        >
    </g>
{/each}

<!-- Ownership markers -->
{#each Object.entries(gameState.land) as [hexId, marker] (hexId)}
    {@const centre = at(hexId)}
    <OwnershipMarker
        x={centre.x}
        y={centre.y + (lowered.has(hexId) ? 24 : 22)}
        color={colorOf(marker.playerId)}
        flipped={marker.flipped}
    />
{/each}

<style>
    .figure {
        font-family: 'Ur Inter', sans-serif;
        font-weight: 800;
        font-size: 19px;
    }
</style>
