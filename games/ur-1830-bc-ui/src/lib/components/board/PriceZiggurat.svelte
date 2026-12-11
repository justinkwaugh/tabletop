<script lang="ts">
    import {
        COLONIZATION_BOX,
        INTERVENTION_BOX,
        LAND_TYPES,
        PRICE_TRACK,
        type UrGameState
    } from '@tabletop/ur-1830-bc'
    import TerrainGlyph from './TerrainGlyph.svelte'
    import { Ink, TerrainFill } from '$lib/utils/palette.js'

    let { prices, height }: { prices: UrGameState['prices']; height: number } = $props()

    // The land price bar as a ziggurat: the cheap boxes are its broad platform, each stage above
    // set back, the dearest boxes the shrine at the top.
    const WIDTH = 230
    const TOP = 40
    const BOTTOM = 8
    const LANE = 30
    const STAGES = [INTERVENTION_BOX, 12, 17, 21, PRICE_TRACK.length - 1]
    const STEPS = PRICE_TRACK.length
    const stepHeight = $derived((height - TOP - BOTTOM) / STEPS)

    function stageOf(box: number) {
        return STAGES.findIndex((last) => box <= last)
    }

    function stepWidth(box: number) {
        return 222 - stageOf(box) * 16
    }

    function stepY(box: number) {
        return height - BOTTOM - (box + 1) * stepHeight
    }

    function laneX(box: number, lane: number) {
        const width = stepWidth(box)
        const right = (WIDTH + width) / 2
        return right - 8 - (LAND_TYPES.length - lane) * LANE + LANE / 2
    }

    const ink = Ink.earthInk
</script>

<svg
    viewBox="0 0 {WIDTH} {height}"
    width={WIDTH}
    {height}
    class="block"
    role="img"
    aria-label="Land prices"
>
    <text x={WIDTH / 2} y="24" text-anchor="middle" class="title" fill={ink}>Land prices</text>
    {#each PRICE_TRACK as price, box (box)}
        {@const width = stepWidth(box)}
        {@const x = (WIDTH - width) / 2}
        {@const y = stepY(box)}
        {@const zone = box <= INTERVENTION_BOX}
        <rect
            {x}
            {y}
            {width}
            height={stepHeight}
            fill={zone ? Ink.clayDark : Ink.clay}
            stroke={Ink.bitumen}
            stroke-width="1.2"
        ></rect>
        <text x={x + 10} y={y + stepHeight / 2 + 5} class="price" fill={Ink.bitumen}>{price}</text>
        {#each LAND_TYPES as type, lane (type)}
            {@const cx = laneX(box, lane)}
            {#if COLONIZATION_BOX[type] === box}
                <rect
                    x={cx - 12}
                    y={y + 2}
                    width="24"
                    height={stepHeight - 4}
                    rx="3"
                    fill="none"
                    stroke={Ink.bitumen}
                    stroke-width="1.4"
                    stroke-dasharray="3 2"
                ></rect>
            {/if}
            {#if prices[type] === box}
                <rect
                    x={cx - 13}
                    y={y + 1}
                    width="26"
                    height={stepHeight - 2}
                    rx="3"
                    fill={TerrainFill[type]}
                    stroke={Ink.bitumen}
                    stroke-width="1.8"
                ></rect>
                <TerrainGlyph {type} x={cx} y={y + stepHeight / 2} size={stepHeight - 4} />
            {/if}
        {/each}
    {/each}
</svg>

<style>
    .title {
        font-family: 'Ur Cinzel', serif;
        font-weight: 700;
        font-size: 19px;
        letter-spacing: 0.05em;
    }
    .price {
        font-family: 'Ur Inter', sans-serif;
        font-weight: 700;
        font-size: 14px;
    }
</style>
