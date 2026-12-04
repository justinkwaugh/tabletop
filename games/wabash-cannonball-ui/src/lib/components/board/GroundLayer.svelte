<script lang="ts">
    import {
        COASTS,
        HACHURE,
        ISLAND,
        PLACE_NAMES,
        RIVERS,
        TERRAIN,
        WATER
    } from '$lib/data/geography.js'
    import { COAST_WIDTH, PLACE_NAME_STYLE, TERRAIN_FILL, WATER_LINES } from '$lib/utils/ground.js'
    import { BOARD_HEIGHT, BOARD_WIDTH } from '$lib/utils/boardGeometry.js'
    import type { BoardRect } from '$lib/utils/pickFocus.js'

    // As far past the board as the frame can show (pickFocus.ts's groundReach); until the frame is
    // measured, the board alone.
    let { reach = undefined }: { reach?: BoardRect } = $props()
    const shownReach = $derived(reach ?? { x: 0, y: 0, width: BOARD_WIDTH, height: BOARD_HEIGHT })

    // The country round the map, under every hex and reaching past the board into the frame's
    // margins: land by terrain, the mountains hachured, the rivers, the lakes and the sea with
    // Long Island, the water-lining off every shore, the coast line, then the place names. It
    // takes no pointer, so the picks and the frame's gestures work as before.
    // One per board drawn, so a second board (full screen) never clips by the first's id.
    const uid = $props.id()
    const waterClipId = `wc-water-clip-${uid}`
    const reachClipId = `wc-reach-clip-${uid}`
</script>

<!-- Cut to the frame's reach: WebKit keeps a bitmap of all the SVG paints, so ground no view can
     show would still cost a phone its memory. -->
<g class="ground" pointer-events="none" aria-hidden="true" clip-path="url(#{reachClipId})">
    <defs>
        <clipPath id={reachClipId}>
            <rect
                x={shownReach.x}
                y={shownReach.y}
                width={shownReach.width}
                height={shownReach.height}
            ></rect>
        </clipPath>
        <clipPath id={waterClipId}>
            <path d="{WATER} {ISLAND}" clip-rule="evenodd"></path>
        </clipPath>
    </defs>
    {#each TERRAIN as { terrain, d } (terrain)}
        <path {d} fill={TERRAIN_FILL[terrain]} fill-rule="evenodd" data-terrain={terrain}></path>
    {/each}
    <path
        class="hachure"
        d={HACHURE}
        fill="none"
        stroke="var(--wc-hachure)"
        stroke-opacity="0.75"
        stroke-width="1"
        stroke-linecap="round"
    ></path>
    {#each RIVERS as river, index (index)}
        <path
            class="river"
            d={river.d}
            fill="none"
            stroke="var(--wc-river)"
            stroke-width={river.width}
            stroke-linecap="round"
        ></path>
    {/each}
    <path class="water" d={WATER} fill="var(--wc-sea)"></path>
    <path class="island" d={ISLAND} fill="var(--wc-terrain-pine)"></path>
    <!-- One clip for every line, so WebKit cuts them to the water once. -->
    <g class="water-lines" clip-path="url(#{waterClipId})">
        {#each WATER_LINES as line (line.band)}
            <path
                class="water-line"
                d={COASTS}
                fill="none"
                stroke="var(--wc-water-line)"
                stroke-opacity={line.alpha}
                stroke-width={line.outer}
            ></path>
            <path
                class="water-gap"
                d={COASTS}
                fill="none"
                stroke="var(--wc-sea)"
                stroke-width={line.inner}
            ></path>
        {/each}
    </g>
    <path class="coast" d={COASTS} fill="none" stroke="var(--wc-coast)" stroke-width={COAST_WIDTH}
    ></path>
    {#each PLACE_NAMES as name (name.text)}
        {@const style = PLACE_NAME_STYLE[name.kind]}
        <text
            class="place-name"
            data-kind={name.kind}
            x={name.x}
            y={name.y}
            text-anchor="middle"
            font-size={name.size}
            font-style={style.fontStyle}
            letter-spacing={name.spacing}
            fill={style.fill}>{name.text}</text
        >
    {/each}
</g>
