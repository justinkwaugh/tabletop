<script lang="ts">
    import { BirdColor } from '@tabletop/volo'
    import { DISC_RADIUS, type BoardView } from '$lib/board/geometry.js'
    import { pieceHeight, pieceLook } from '$lib/board/pieces.js'

    // A bird's piece standing on its point (the origin): a pebble pointing `heading`, or with
    // `discs` the edition's plain disc. The board draws every piece's shadow under all the pieces,
    // so one never falls across a neighbour; a piece on its own brings its shadow.
    let {
        color,
        view,
        discs,
        heading,
        shadow = true,
        turnable = false
    }: {
        color: BirdColor
        view: BoardView
        discs: boolean
        heading: number
        shadow?: boolean
        // Room for the look the board's animator shows while the piece turns.
        turnable?: boolean
    } = $props()

    const look = $derived(
        pieceLook(discs, view, color === BirdColor.Yellow ? 'yellow' : 'blue', heading)
    )
    const shadowLook = $derived(pieceLook(discs, view, 'shadow', heading))

    // Taps land on a disc's outline, not the image's box; a pebble fits inside it.
    const ry = $derived(DISC_RADIUS * view.tilt)
    const lift = $derived(view.height(pieceHeight(discs)))
    const outline = $derived(
        `M ${-DISC_RADIUS} ${-lift} L ${-DISC_RADIUS} 0 ` +
            `A ${DISC_RADIUS} ${ry} 0 0 0 ${DISC_RADIUS} 0 L ${DISC_RADIUS} ${-lift} ` +
            `A ${DISC_RADIUS} ${ry} 0 0 0 ${-DISC_RADIUS} ${-lift} Z`
    )
</script>

{#if shadow}
    <image
        href={shadowLook.url}
        x={shadowLook.x}
        y={shadowLook.y}
        width={shadowLook.width}
        height={shadowLook.height}
        class="shadow"
    ></image>
{/if}
<image
    href={look.url}
    x={look.x}
    y={look.y}
    width={look.width}
    height={look.height}
    class="body rest"
></image>
{#if turnable}
    <image class="body turning" style="display: none"></image>
{/if}
<path d={outline} class="hit"></path>

<style>
    .shadow,
    .body {
        pointer-events: none;
    }

    .hit {
        fill: transparent;
    }
</style>
