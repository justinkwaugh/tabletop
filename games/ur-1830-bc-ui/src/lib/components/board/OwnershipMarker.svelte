<script lang="ts">
    import type { Color } from '@tabletop/common'
    import { SealEdge, SealFill } from '$lib/utils/palette.js'
    import { BACK_PICTURE, SEAT_PICTURE } from '$lib/utils/markerArt.js'

    // A player's ownership marker, centred on (x, y): a card in the seat colour with the seat's
    // picture. Sold land keeps its marker face down, showing the signpost on the back.
    let {
        x,
        y,
        size = 36,
        color,
        flipped = false
    }: {
        x: number
        y: number
        size?: number
        color: Color | undefined
        flipped?: boolean
    } = $props()

    const fill = $derived((color && SealFill[color]) ?? '#ddd')
    const edge = $derived((color && SealEdge[color]) ?? '#888')
    const picture = $derived(flipped ? BACK_PICTURE : color && SEAT_PICTURE[color])

    const INK = '#231a16'
    const BACK = '#5e4034'
    const BACK_EDGE = '#2b1918'
    // The outline round the white figures, in picture units.
    const OUTLINE = 3
</script>

<g transform="translate({x} {y})">
    <rect
        x={-size / 2}
        y={-size / 2}
        width={size}
        height={size}
        rx={size * 0.06}
        fill={flipped ? BACK : fill}
        stroke={flipped ? BACK_EDGE : edge}
        stroke-width={size * 0.06}
    ></rect>
    {#if picture}
        <g
            transform="scale({(size * 0.86) / 100}) translate(-50 -50)"
            stroke-linecap="round"
            stroke-linejoin="round"
        >
            {#each picture.limbs as [d, width], index (index)}
                <path {d} fill="none" stroke={INK} stroke-width={width + 2 * OUTLINE}></path>
            {/each}
            {#each picture.body as d, index (index)}
                <path {d} fill={INK} stroke={INK} stroke-width={2 * OUTLINE}></path>
            {/each}
            {#each picture.limbs as [d, width], index (index)}
                <path {d} fill="none" stroke="#ffffff" stroke-width={width}></path>
            {/each}
            {#each picture.body as d, index (index)}
                <path {d} fill="#ffffff"></path>
            {/each}
            <path d={picture.ink} fill="none" stroke={INK} stroke-width="2"></path>
            <path d={picture.solid} fill={INK} stroke={INK} stroke-width="0.8"></path>
        </g>
    {/if}
</g>
