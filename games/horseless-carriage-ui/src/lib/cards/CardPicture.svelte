<script lang="ts">
    import {
        VEHICLE_NAMES,
        cellKey,
        totalVehicles,
        vehicleCounts,
        type DemandCard
    } from '@tabletop/horseless-carriage'
    import { VEHICLE_SHAPES } from '$lib/images/shapes.js'
    import { vehicleWords } from '$lib/words/counted.js'

    // The published card: its year above, the quadrant with its sparks, the punch clocks below.
    let { card, width = 74 }: { card: DemandCard; width?: number } = $props()

    const SQUARE = 21
    const spots = $derived.by(() => {
        const stacked = new Map<string, number>()
        return card.spots.map(({ column, row, vehicle }) => {
            const key = cellKey({ x: column, y: row })
            const before = stacked.get(key) ?? 0
            stacked.set(key, before + 1)
            return { column, row, vehicle, before }
        })
    })
    const words = $derived.by(() => {
        const sparks = vehicleCounts(
            (vehicle) => card.spots.filter((spot) => spot.vehicle === vehicle).length
        )
        return totalVehicles(sparks) === 0 ? 'no sparks' : `sparks for ${vehicleWords(sparks)}`
    })
</script>

<svg
    viewBox="0 0 96 128"
    {width}
    height={(width * 128) / 96}
    role="img"
    aria-label="Year {card.year} card, {words}, {card.clocks} clocks"
>
    <rect class="card" x="1.5" y="1.5" width="93" height="125"></rect>
    <text class="year" x="48" y="19">Year {card.year}</text>
    <g transform="translate(6 25)">
        {#each { length: 16 } as _square, index (index)}
            <rect
                class="square"
                x={(index % 4) * SQUARE}
                y={Math.floor(index / 4) * SQUARE}
                width={SQUARE}
                height={SQUARE}
            ></rect>
        {/each}
        {#each spots as { column, row, vehicle, before }, index (index)}
            <g transform="translate({column * SQUARE + before * 3} {row * SQUARE - before * 3})">
                <title>{VEHICLE_NAMES[vehicle].one}</title>
                <rect class="spark" width={SQUARE} height={SQUARE} fill="var(--hc-{vehicle})"
                ></rect>
                <path d={VEHICLE_SHAPES[vehicle]} transform="translate(1.5 1.5) scale(0.18)"></path>
            </g>
        {/each}
        {#if spots.length === 0}<text class="none" x="42" y="47">No sparks</text>{/if}
    </g>
    {#each { length: card.clocks } as _clock, index (index)}
        <g transform="translate({48 + (index - (card.clocks - 1) / 2) * 15} 118)">
            <circle r="5.8"></circle>
            <path class="hand" d="M0 -3.4V.4L-2 1.8"></path>
        </g>
    {/each}
</svg>

<style>
    svg {
        display: block;
        flex: none;
    }

    .card {
        fill: var(--hc-cream);
        stroke: var(--hc-ink);
        stroke-width: 3;
    }

    .square {
        fill: #e3e2e6;
        stroke: var(--hc-ink);
        stroke-width: 0.8;
    }

    .spark {
        stroke: var(--hc-ink);
        stroke-width: 1.6;
    }

    path {
        fill: var(--hc-cream);
    }

    text {
        font-family: var(--hc-display);
        text-anchor: middle;
        fill: var(--hc-ink);
    }

    .year {
        font-size: 15px;
    }

    .none {
        font-size: 13px;
        paint-order: stroke;
        stroke: #e3e2e6;
        stroke-width: 5;
    }

    circle {
        fill: var(--hc-ink);
    }

    .hand {
        fill: none;
        stroke: var(--hc-cream);
        stroke-width: 1.4;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
</style>
