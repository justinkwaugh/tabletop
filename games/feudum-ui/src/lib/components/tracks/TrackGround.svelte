<script lang="ts">
    import type { Color } from '@tabletop/common'
    import {
        EpicVoyageTrack,
        EpochTrack,
        MilitaryServiceTrack,
        RegionIds,
        RegionTileChart,
        type HydratedFeudumGameState
    } from '@tabletop/feudum'
    import { MapAsset, assetUrl } from '$lib/art/assetMap.js'
    import { TrackSpaceRadius as SpaceRadius } from '$lib/model/ownChips.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import {
        BarrelSize,
        EpochRayMarks,
        EpochRays,
        ServiceSpaces,
        StackCentres,
        StackSize,
        SunCentre,
        TileChart,
        TileChartRows,
        VoyageSpaces,
        seatBarrelCentre,
        trackPlace
    } from '$lib/utils/boardGeometry.js'
    import { BarrelPath, CatapultPath, RefillPath, WritPath } from '$lib/utils/trackShape.js'

    /** R-4.3, R-4.10, R-4.11, R-4.12 Drawn where there is no print. */
    let {
        state,
        paintOf,
        colourOf
    }: {
        state: HydratedFeudumGameState
        paintOf: (playerId: string) => SeatPaint
        colourOf: (playerId: string) => Color
    } = $props()

    const RayReach = 150
    const MarkSize = 18
    const ChartColumns = ['farm', 'town', 'feudum'] as const
    const ChartHeads = { farm: 'Fm', town: 'Tn', feudum: 'Fd' } as const
    const Numerals = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV', 5: 'V' } as const
    const ServiceOval = { rx: 40, ry: 14 } as const
</script>

{#if !assetUrl(MapAsset)}
    <g data-drawn-sky style:font-family="var(--feudum-font-title)">
        {#each EpochTrack as sunray (sunray.id)}
            {@const at = trackPlace(EpochRays, sunray.id)}
            {@const mark = trackPlace(EpochRayMarks, sunray.id)}
            <g>
                <line
                    x1={SunCentre.x}
                    y1={SunCentre.y}
                    x2={SunCentre.x +
                        ((mark.x - SunCentre.x) /
                            Math.hypot(mark.x - SunCentre.x, mark.y - SunCentre.y)) *
                            RayReach}
                    y2={SunCentre.y +
                        ((mark.y - SunCentre.y) /
                            Math.hypot(mark.x - SunCentre.x, mark.y - SunCentre.y)) *
                            RayReach}
                    stroke="var(--feudum-sky-dawn)"
                    stroke-width="5"
                    stroke-linecap="round"
                ></line>
                <text
                    x={at.x}
                    y={at.y + 6}
                    text-anchor="middle"
                    font-size="18"
                    fill="var(--feudum-map-ink)">{sunray.ray}</text
                >
                <g data-ray={sunray.ray}>
                    {#if sunray.mapDirection}
                        <text
                            x={mark.x - 12}
                            y={mark.y + 6}
                            text-anchor="middle"
                            font-size="16"
                            fill="var(--feudum-text)">{sunray.mapDirection}</text
                        >
                    {/if}
                    {#if sunray.disloyalty}
                        <svg
                            x={mark.x + 2}
                            y={mark.y - MarkSize / 2}
                            width={MarkSize}
                            height={MarkSize}
                            viewBox="0 0 24 24"
                            data-mark="catapult"
                        >
                            <path d={CatapultPath} fill="var(--feudum-text)"></path>
                        </svg>
                    {/if}
                    {#if sunray.guildRefill}
                        <svg
                            x={mark.x + 2}
                            y={mark.y - MarkSize / 2}
                            width={MarkSize}
                            height={MarkSize}
                            viewBox="0 0 24 24"
                            data-mark="refill"
                        >
                            <path d={RefillPath} fill="var(--feudum-text)"></path>
                        </svg>
                    {/if}
                </g>
            </g>
        {/each}
    </g>

    <g data-drawn-chart style:font-family="var(--feudum-font-text)">
        <rect
            x={TileChart.x}
            y={TileChart.y}
            width={TileChart.width}
            height={TileChart.height}
            rx="4"
            fill="var(--feudum-parchment)"
            stroke="var(--feudum-map-ink)"
        ></rect>
        {#each ChartColumns as column, index (column)}
            <text
                x={TileChart.columns[index + 1]}
                y={TileChart.headerY}
                text-anchor="middle"
                font-size="11"
                fill="var(--feudum-ink)">{ChartHeads[column]}</text
            >
        {/each}
        {#each RegionTileChart as row (row.id)}
            {@const at = trackPlace(TileChartRows, row.id)}
            <g data-chart-row={row.tileEpoch}>
                <text
                    x={at.x}
                    y={at.y + 4}
                    text-anchor="middle"
                    font-size="12"
                    fill="var(--feudum-ink)">{Numerals[row.tileEpoch]}</text
                >
                {#if row.vp}
                    {#each ChartColumns as column, index (column)}
                        <text
                            x={TileChart.columns[index + 1]}
                            y={at.y + 4}
                            text-anchor="middle"
                            font-size="12"
                            fill="var(--feudum-ink)">{row.vp[column]}</text
                        >
                    {/each}
                {:else}
                    <line
                        x1={TileChart.columns[1] - 8}
                        y1={at.y}
                        x2={TileChart.columns[3] + 6}
                        y2={at.y}
                        stroke="var(--feudum-ink)"
                        stroke-width="1.5"
                    ></line>
                {/if}
            </g>
        {/each}
    </g>
    {#each RegionIds as region (region)}
        {@const centre = StackCentres[region]}
        <rect
            x={centre.x - StackSize / 2}
            y={centre.y - StackSize / 2}
            width={StackSize}
            height={StackSize}
            fill="var(--feudum-parchment-shade)"
            stroke="var(--feudum-map-ink)"
        ></rect>
        {#if state.regionStacks[region].length === 0}
            <text
                x={centre.x}
                y={centre.y + 10}
                text-anchor="middle"
                font-size="28"
                fill="var(--feudum-ink)"
                style:font-family="var(--feudum-font-title)"
                data-printed-v>V</text
            >
        {/if}
    {/each}
    <g data-drawn-tracks style:font-family="var(--feudum-font-text)">
        {#each EpicVoyageTrack as space (space.id)}
            {@const at = trackPlace(VoyageSpaces, space.id)}
            <g>
                <circle
                    cx={at.x}
                    cy={at.y}
                    r={SpaceRadius}
                    fill="var(--feudum-parchment)"
                    stroke="var(--feudum-map-ink)"
                ></circle>
                <text
                    x={at.x}
                    y={at.y + 5}
                    text-anchor="middle"
                    font-size="14"
                    fill="var(--feudum-ink)">{space.space}</text
                >
                {#if space.writDraw}
                    <svg
                        x={at.x - 8}
                        y={at.y - SpaceRadius - 18}
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        data-writ-icon={space.space}
                    >
                        <path
                            d={WritPath}
                            fill="var(--feudum-parchment)"
                            stroke="var(--feudum-map-ink)"
                            stroke-width="1.5"
                        ></path>
                    </svg>
                {/if}
            </g>
        {/each}
        {#each MilitaryServiceTrack as space (space.id)}
            {@const at = trackPlace(ServiceSpaces, space.id)}
            <g>
                <ellipse
                    cx={at.x}
                    cy={at.y}
                    rx={ServiceOval.rx}
                    ry={ServiceOval.ry}
                    fill="var(--feudum-parchment)"
                    stroke="var(--feudum-map-ink)"
                ></ellipse>
                <text
                    x={at.x}
                    y={at.y + 5}
                    text-anchor="middle"
                    font-size="14"
                    fill="var(--feudum-ink)">{space.penalty}</text
                >
            </g>
        {/each}
    </g>
    {#each state.players as player (player.playerId)}
        {@const centre = seatBarrelCentre(colourOf(player.playerId), player.color)}
        {@const paint = paintOf(player.playerId)}
        <svg
            data-drawn-barrel={player.playerId}
            x={centre.x - BarrelSize / 2}
            y={centre.y - BarrelSize / 2}
            width={BarrelSize}
            height={BarrelSize}
            viewBox="0 0 24 24"
        >
            <path d={BarrelPath} fill={paint.fill} stroke={paint.edge} stroke-width="1"></path>
        </svg>
    {/each}
{/if}
