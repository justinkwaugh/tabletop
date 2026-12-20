<svelte:options namespace="svg" />

<script lang="ts">
    import type { BoundingBox } from '@tabletop/common'
    import { APARTMENT_ART, GARDEN_ART, HOUSE_ART } from '$lib/utils/art.js'
    import { CAPS_SHIFT, SQUARE, gardenTurn } from '$lib/utils/geometry.js'

    // A house or an apartment building with its number, and its garden where it has one.
    let {
        box,
        garden,
        apartment,
        label,
        reached = false
    }: {
        box: BoundingBox
        garden?: BoundingBox
        apartment: boolean
        label: string
        reached?: boolean
    } = $props()

    const size = $derived(label.length > 1 && apartment ? 11.5 : 13 * 1.25)
</script>

{#if garden}
    <g transform={gardenTurn(garden)}>
        <image href={GARDEN_ART} width={SQUARE * 2} height={SQUARE} preserveAspectRatio="none"
        ></image>
    </g>
    <rect
        x={garden.x}
        y={garden.y}
        width={garden.width}
        height={garden.height}
        class="fc-piece-edge"
    ></rect>
{/if}
<image
    href={apartment ? APARTMENT_ART : HOUSE_ART}
    x={box.x}
    y={box.y}
    width={box.width}
    height={box.height}
    preserveAspectRatio="none"
></image>
<rect x={box.x} y={box.y} width={box.width} height={box.height} class="fc-piece-edge" class:reached
></rect>
<circle cx={box.x + box.width - 15} cy={box.y + 15} r="13" class="fc-number-disc"></circle>
<text
    x={box.x + box.width - 15}
    y={box.y + 15 + size * CAPS_SHIFT}
    class="fc-number"
    font-size={size}>{label}</text
>

<style>
    .reached {
        stroke: var(--fc-mustard);
        stroke-width: 5;
    }
</style>
