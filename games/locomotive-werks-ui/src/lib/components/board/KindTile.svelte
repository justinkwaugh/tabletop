<script lang="ts">
    import { locomotiveData, type LocomotiveId } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { kindColor, kindOf, locomotiveName } from '$lib/utils/locomotives.js'
    import KindShape from '../KindShape.svelte'

    // A locomotive as a tile: its kind's colour and its generation numeral, with the kind's shape
    // in the corner under the site's colour-blind palette. `pale` draws one not yet in play.
    let {
        locomotiveId,
        size,
        pale = false
    }: { locomotiveId: LocomotiveId; size?: number; pale?: boolean } = $props()

    const gameSession = getGameSession()
</script>

<span
    class="tile"
    class:pale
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
        font-family: var(--lw-serif);
        font-size: calc(var(--size) * 0.72);
        font-weight: 700;
        line-height: 1;
    }

    /* Not yet in play: the same tile, faded into the card. */
    .pale {
        opacity: 0.4;
        box-shadow: none;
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
