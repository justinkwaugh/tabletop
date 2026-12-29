<script lang="ts">
    import {
        DIMENSIONS,
        VEHICLES,
        WINDOW_SIZES,
        stationRect,
        type Brochure,
        type PlacedStation
    } from '@tabletop/horseless-carriage'
    import { CELL, scaled } from '$lib/factory/floorShape.js'
    import { VEHICLE_SHAPES } from '$lib/images/shapes.js'

    // What the dealership sells, written on the empty part of its tile.
    let { station, brochure }: { station: PlacedStation; brochure: Brochure } = $props()

    const SIGN = 0.95 * CELL
    const box = $derived.by(() => {
        const { x, y, width, height } = scaled(stationRect(station))
        switch (station.rotation) {
            case 1:
                return { x, y, width: width - SIGN, height }
            case 2:
                return { x, y, width, height: height - SIGN }
            case 3:
                return { x: x + SIGN, y, width: width - SIGN, height }
            default:
                return { x, y: y + SIGN, width, height: height - SIGN }
        }
    })

    const CHIP = 25
    const perRow = $derived(Math.min(5, Math.floor((box.width - 12) / (CHIP + 3))))
    const rows = $derived(Math.ceil(DIMENSIONS.length / perRow))
    const left = $derived(box.x + (box.width - perRow * (CHIP + 3) + 3) / 2)
    const wares = $derived(VEHICLES.filter((vehicle) => brochure.makes[vehicle] > 0))
    const view = $derived(WINDOW_SIZES[brochure.window])
    const PANE = 8

    // The cars, then the window, in one line or two.
    const wide = $derived(wares.length * 52 + view.width * PANE + 10 <= box.width - 8)
    const top = $derived(
        box.y + (box.height - rows * (CHIP + 3) - (wide ? 30 : wares.length * 25 + 26)) / 2
    )
    const wareTop = $derived(top + rows * (CHIP + 3) + 4)
    const lineWidth = $derived(wares.length * 52 + view.width * PANE)
    const lineLeft = $derived(box.x + (box.width - lineWidth) / 2)
</script>

<g class="notice" class:short={!brochure.meetsMinimums}>
    {#each DIMENSIONS as dimension, index (dimension)}
        {@const x = left + (index % perRow) * (CHIP + 3)}
        {@const y = top + Math.floor(index / perRow) * (CHIP + 3)}
        {@const value = brochure.specs[dimension]}
        <rect
            class="chip"
            class:none={value === 0}
            {x}
            {y}
            width={CHIP}
            height={CHIP}
            style:--chip="var(--hc-{dimension})"
        ></rect>
        <text
            class="value"
            class:none={value === 0}
            x={x + CHIP / 2}
            y={y + 18}
            style:--chip="var(--hc-{dimension})">{value}</text
        >
    {/each}
    {#each wares as vehicle, index (vehicle)}
        {@const x = wide ? lineLeft + index * 52 : box.x + box.width / 2 - 24}
        {@const y = wide ? wareTop : wareTop + index * 25}
        <text class="count" x={x + 8} y={y + 19}>{brochure.makes[vehicle]}</text>
        <path
            d={VEHICLE_SHAPES[vehicle]}
            fill="var(--hc-{vehicle})"
            transform="translate({x + 15} {y - 5}) scale(0.34)"
        ></path>
    {/each}
    <g
        class="window"
        transform="translate({wide
            ? lineLeft + wares.length * 52 + 4
            : box.x + box.width / 2 - (view.width * PANE) / 2} {wide
            ? wareTop + 13 - (view.height * PANE) / 2
            : wareTop + wares.length * 25 + 2})"
    >
        <rect width={view.width * PANE} height={view.height * PANE}></rect>
        <path
            d="{view.width > 1 ? `M${PANE} 0v${view.height * PANE}` : ''}{view.width > 2
                ? `M${2 * PANE} 0v${view.height * PANE}`
                : ''}{view.height > 1 ? `M0 ${PANE}h${view.width * PANE}` : ''}{view.height > 2
                ? `M0 ${2 * PANE}h${view.width * PANE}`
                : ''}"
        ></path>
    </g>
</g>

<style>
    .notice {
        pointer-events: none;
    }

    .short {
        opacity: 0.55;
    }

    .chip {
        fill: var(--chip);
    }

    .chip.none {
        fill: var(--hc-cream);
        stroke: var(--chip);
        stroke-width: 1.5;
    }

    text {
        font-family: var(--hc-display);
        text-anchor: middle;
    }

    .value {
        font-size: 15px;
        fill: #fff;
    }

    .value.none {
        fill: var(--chip);
    }

    .count {
        font-size: 17px;
        fill: var(--notice-ink, var(--hc-ink));
    }

    .window rect {
        fill: var(--hc-cream);
        stroke: var(--hc-ink);
        stroke-width: 2.4;
    }

    .window path {
        stroke: var(--hc-ink);
        stroke-width: 1.2;
    }
</style>
