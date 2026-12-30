<script lang="ts">
    import {
        DIMENSION_NAMES,
        Zone,
        type Cell,
        type Dimension,
        type Side
    } from '@tabletop/horseless-carriage'
    import { CELL, SIDE_TURNS } from '$lib/factory/floorShape.js'

    let {
        cell,
        dimension,
        zone,
        side
    }: { cell: Cell; dimension: Dimension; zone: Zone; side: Side } = $props()

    const HATCH: Record<Zone, string> = {
        [Zone.A]: 'M0 10 10 0M30 0 40 10M0 30 10 40M30 40 40 30M0 10 10 20 0 30M40 10 30 20 40 30',
        [Zone.B]: 'M0 6H40M0 13H40M0 20H40M0 27H40M0 34H40',
        [Zone.C]: 'M0 28 12 40M0 14 26 40M0 0 40 40M14 0 40 26M28 0 40 12',
        [Zone.D]:
            'M0 28 12 40M0 14 26 40M0 0 40 40M14 0 40 26M28 0 40 12M40 28 28 40M40 14 14 40M40 0 0 40M26 0 0 26M12 0 0 12'
    }
</script>

<g transform="translate({cell.x * CELL} {cell.y * CELL})">
    <title>{DIMENSION_NAMES[dimension]}</title>
    <rect class={zone} x="0.75" y="0.75" width={CELL - 1.5} height={CELL - 1.5}></rect>
    <path class="hatch" d={HATCH[zone]}></path>
    <path
        class="arrow"
        d="M7.5 5.5H21L34.5 20 21 34.5H7.5L16.5 20Z"
        transform="rotate({SIDE_TURNS[side]} 20 20)"
        fill="var(--hc-{dimension})"
    ></path>
</g>

<style>
    rect {
        stroke: var(--hc-ink);
        stroke-width: 1.5;
    }

    .A {
        fill: #f6f4ef;
    }

    .B {
        fill: #c9c2c1;
    }

    .C {
        fill: #948c89;
    }

    .D {
        fill: #66625f;
    }

    .hatch {
        fill: none;
        stroke: var(--hc-ink);
        stroke-width: 0.8;
        opacity: 0.35;
    }

    .arrow {
        stroke: var(--hc-ink);
        stroke-width: 3.6;
        stroke-linejoin: round;
        paint-order: stroke;
    }
</style>
