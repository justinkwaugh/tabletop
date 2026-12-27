<script lang="ts">
    import { TRANSPORTER_NAMES, type TransporterKind } from '@tabletop/roads-and-boats'
    import { SILHOUETTES } from '$lib/pieces/silhouettes.js'

    let {
        kind,
        fill,
        width = 30,
        halo = false
    }: {
        kind: TransporterKind
        fill: string
        width?: number
        halo?: boolean
    } = $props()

    const shape = $derived(SILHOUETTES[kind])
    const unit = $derived(shape.width / width)
    const height = $derived((shape.height * width) / shape.width)
    const deep = $derived(Math.max(2, Math.min(5, width / 16)) * unit)
</script>

<svg
    width={width + 5}
    height={height + 5}
    viewBox="{-1.2 * unit} {-1.2 * unit} {shape.width + 5 * unit} {shape.height + 5 * unit}"
    role="img"
    aria-label={TRANSPORTER_NAMES[kind]}
>
    {#if halo}
        <path class="rim" d={shape.path} stroke-width={15 * unit}></path>
        <path class="white" d={shape.path} stroke-width={10 * unit}></path>
    {/if}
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

    .rim,
    .white {
        fill: none;
    }

    .white {
        stroke: #fff;
    }
</style>
