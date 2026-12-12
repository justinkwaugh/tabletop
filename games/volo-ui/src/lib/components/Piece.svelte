<script lang="ts">
    import { BirdColor } from '@tabletop/volo'
    import { DISC_RADIUS, PEBBLE_THICKNESS, type BoardView } from '$lib/board/geometry.js'
    import { pieceLook } from '$lib/board/pieces.js'
    import LookImage from './LookImage.svelte'
    import TurningLook from './TurningLook.svelte'

    // A bird's piece standing on its point (the origin): a pebble pointing `heading`. The board draws every piece's shadow under all the pieces,
    // so one never falls across a neighbour; a piece on its own brings its shadow.
    let {
        color,
        view,
        heading,
        shadow = true,
        turnable = false
    }: {
        color: BirdColor
        view: BoardView
        heading: number
        shadow?: boolean
        // Room for the look the board's animator shows while the piece turns.
        turnable?: boolean
    } = $props()

    const look = $derived(pieceLook(view, color === BirdColor.Yellow ? 'yellow' : 'blue', heading))
    const shadowLook = $derived(pieceLook(view, 'shadow', heading))

    // Taps land on a round outline, not the image's box; the pebble fits inside it.
    const ry = $derived(DISC_RADIUS * view.tilt)
    const lift = $derived(view.height(PEBBLE_THICKNESS))
    const outline = $derived(
        `M ${-DISC_RADIUS} ${-lift} L ${-DISC_RADIUS} 0 ` +
            `A ${DISC_RADIUS} ${ry} 0 0 0 ${DISC_RADIUS} 0 L ${DISC_RADIUS} ${-lift} ` +
            `A ${DISC_RADIUS} ${ry} 0 0 0 ${-DISC_RADIUS} ${-lift} Z`
    )
</script>

{#if shadow}
    <LookImage look={shadowLook} class="shadow" />
{/if}
<LookImage {look} class="body rest" />
{#if turnable}
    <TurningLook class="body" />
{/if}
<path d={outline} class="hit"></path>

<style>
    .hit {
        fill: transparent;
    }
</style>
