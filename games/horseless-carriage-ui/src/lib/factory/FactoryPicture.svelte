<script lang="ts">
    import type { Snippet } from 'svelte'
    import {
        FloorKind,
        STATIONS,
        StationKind,
        indicatorId,
        stationName,
        type Brand,
        type Brochure,
        type Factory
    } from '@tabletop/horseless-carriage'
    import { ground } from '$lib/images/files.js'
    import { stationArt } from '$lib/images/stationArt.js'
    import ArrowPiece from '$lib/pieces/ArrowPiece.svelte'
    import DealerNotice from '$lib/pieces/DealerNotice.svelte'
    import { CELL, floorPose, sideTowards, stationPose } from './floorShape.js'

    let {
        factory,
        brand,
        brochures = [],
        planned,
        dimmed,
        under
    }: {
        factory: Factory
        brand: Brand
        brochures?: readonly Brochure[]
        /** Pieces that are not built yet, drawn as on a blueprint. */
        planned?: ReadonlySet<string>
        /** Pieces that stand back while others are shown. */
        dimmed?: (pieceId: string) => boolean
        /** What lies on the floor below the stations. */
        under?: Snippet
    } = $props()

    const FLOORS: Record<FloorKind, string> = {
        [FloorKind.Main]: ground.factoryFloorA,
        [FloorKind.Expansion]: ground.factoryFloorAddonA
    }
    const stations = $derived(new Map(factory.stations.map((station) => [station.id, station])))
</script>

{#each factory.floors as floor, index (index)}
    {@const { transform, width, height } = floorPose(floor)}
    <image href={FLOORS[floor.kind]} {transform} {width} {height}></image>
{/each}
{@render under?.()}
{#each factory.stations as station (station.id)}
    {@const { href, blueprint, quarters } = stationArt(station.type, brand, station.mirrored)}
    {@const { transform, width, height } = stationPose(station, quarters)}
    {@const brochure = brochures.find(({ dealerId }) => dealerId === station.id)}
    {@const isPlanned = planned?.has(station.id) ?? false}
    <g
        class="piece"
        class:planned={isPlanned}
        class:dimmed={dimmed?.(station.id)}
        data-piece={station.id}
    >
        <title>{stationName(station.type, brand)}</title>
        <g {transform}>
            {#if isPlanned}<rect class="paper" {width} {height}></rect>{/if}
            <image href={isPlanned ? blueprint : href} {width} {height} preserveAspectRatio="none"
            ></image>
            <rect class="edge" x="0.6" y="0.6" width={width - 1.2} height={height - 1.2}></rect>
        </g>
        {#if brochure}<DealerNotice {station} {brochure} />{/if}
    </g>
{/each}
{#each factory.indicators as arrow (indicatorId(arrow))}
    {@const target = stations.get(arrow.stationId)}
    {@const kind = target && STATIONS[target.type]}
    {#if target && kind?.kind === StationKind.Technology}
        <g
            class="piece"
            class:planned={planned?.has(indicatorId(arrow))}
            class:dimmed={dimmed?.(indicatorId(arrow))}
            data-piece={indicatorId(arrow)}
        >
            <ArrowPiece
                cell={arrow}
                dimension={arrow.dimension}
                zone={kind.zone}
                side={sideTowards(arrow, target)}
            />
            <rect
                class="edge laid"
                x={arrow.x * CELL + 1.5}
                y={arrow.y * CELL + 1.5}
                width={CELL - 3}
                height={CELL - 3}
            ></rect>
        </g>
    {/if}
{/each}

<style>
    .edge {
        fill: none;
        stroke: var(--hc-ink);
        stroke-width: 1.2;
    }

    .laid {
        display: none;
    }

    .paper {
        fill: var(--hc-plan);
    }

    .planned .edge {
        display: inline;
        stroke: var(--hc-cream);
        stroke-width: 3;
        stroke-dasharray: 11 6;
    }

    .planned {
        --notice-ink: var(--hc-cream);
    }

    .dimmed {
        opacity: 0.35;
    }
</style>
