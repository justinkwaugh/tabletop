<script lang="ts">
    import { locomotiveData, type LocomotiveId } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { kindColor, kindOf, locomotiveName } from '$lib/utils/locomotives.js'
    import KindShape from '../KindShape.svelte'

    // A locomotive as a tile: its kind's colour and its generation numeral, with the kind's shape
    // in the corner under the site's colour-blind palette. `plate` casts it as a builder's plate
    // (the board's rows), `pale` fades one not yet in play into the paper.
    let {
        locomotiveId,
        size,
        pale = false,
        plate = false
    }: { locomotiveId: LocomotiveId; size?: number; pale?: boolean; plate?: boolean } = $props()

    const gameSession = getGameSession()
</script>

<span
    class="tile"
    class:pale
    class:plate
    style:--size={size === undefined ? undefined : `${size}px`}
    style:--kind={kindColor(locomotiveId, gameSession.kindPalette)}
    role="img"
    aria-label={locomotiveName(locomotiveId)}
    >{locomotiveData(locomotiveId).generation}{#if gameSession.colorBlind}<svg
            class="shape"
            viewBox="-7 -7 14 14"
            aria-hidden="true"><KindShape kind={kindOf(locomotiveId)} size={11} /></svg
        >{/if}</span
>

<style>
    /* Sized by `size`, else by the board's tile size for the layout. */
    .tile {
        --size: var(--lw-tile-size, 30px);
        position: relative;
        display: inline-flex;
        flex: none;
        align-items: center;
        justify-content: center;
        width: var(--size);
        height: var(--size);
        border-radius: calc(var(--size) * 0.2);
        background: var(--kind);
        box-shadow: inset 0 0 0 1px var(--lw-tile-edge);
        color: var(--lw-tile-ink);
        font-family: var(--lw-words);
        font-size: calc(var(--size) * 0.72);
        font-weight: 700;
        line-height: 1;
    }

    /* A builder's plate: enamel over cast metal, a raised rim, two rivets, an embossed number. */
    .plate {
        border-radius: 4px;
        background:
            radial-gradient(circle at 4px 4px, #00000059 0 1.1px, #ffffff59 1.4px, transparent 2px),
            radial-gradient(
                circle at calc(100% - 4px) 4px,
                #00000059 0 1.1px,
                #ffffff59 1.4px,
                transparent 2px
            ),
            linear-gradient(165deg, #ffffff4d 0, #ffffff00 42%, #0000002e 100%), var(--kind);
        box-shadow:
            inset 0 0 0 1.5px var(--lw-tile-edge),
            inset 0 0 0 3px #ffffff33,
            0 1px 1.5px #0000004d;
        font-family: var(--lw-figures);
        text-shadow:
            0 1px 0 #ffffff66,
            0 -1px 0 #00000026;
    }

    /* Not yet in play: the same tile, faded into the paper. */
    .pale {
        background: color-mix(in srgb, var(--kind) 34%, var(--lw-card));
        box-shadow: none;
        color: var(--lw-tile-pale-ink);
        text-shadow: none;
    }

    .pale .shape {
        opacity: 0.4;
    }

    .shape {
        position: absolute;
        right: calc(var(--size) * -0.14);
        bottom: calc(var(--size) * -0.14);
        width: calc(var(--size) * 0.42);
        height: calc(var(--size) * 0.42);
        stroke: var(--lw-shape-edge);
        stroke-width: 1.6;
    }

    .shape :global(.kind-shape) {
        fill: var(--lw-shape);
    }
</style>
