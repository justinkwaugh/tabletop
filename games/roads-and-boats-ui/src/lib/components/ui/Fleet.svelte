<script lang="ts">
    import { TRANSPORTER_NAMES, type TransporterKind } from '@tabletop/roads-and-boats'
    import { fleetView } from '$lib/pieces/fleetView.js'

    let {
        kind,
        fill,
        width = 30
    }: { kind: TransporterKind; fill: string; width?: number } = $props()

    const { shape, unit, deep, frame } = $derived(fleetView(kind, width))
</script>

<svg {...frame} role="img" aria-label={TRANSPORTER_NAMES[kind]}>
    <path
        class="side"
        transform="translate({deep} {deep})"
        d={shape.path}
        stroke-width={1.8 * unit}
        style:--fill={fill}
    ></path>
    <path d={shape.path} stroke-width={1.8 * unit} style:fill></path>
</svg>

<style>
    svg {
        display: block;
        flex: none;
        overflow: visible;
    }

    path {
        fill-rule: evenodd;
        stroke: var(--rb-ink);
        stroke-linejoin: round;
    }

    .side {
        fill: color-mix(in srgb, var(--fill) 58%, var(--rb-ink));
    }
</style>
