<script lang="ts">
    import { Facing, type PyramidSize } from '@tabletop/card-territory'
    import { lookBox, lookFor } from '../board/looks.js'
    import { lookUrl } from '../board/lookImages.js'
    import { TILTED_VIEW } from '../board/view.js'
    import { poseOfFacing } from '../board/poses.js'
    import { recentTone } from '../board/recentTone.js'
    import { snapOf } from '../board/snap.js'
    import { drawPyramid, type PyramidColor } from '../board/pyramid.js'
    import { brushStroke } from '../board/brush.js'

    // A pyramid drawn small for a phone's prompt, as a choice leaves it: standing at its size, in
    // its colour, as the board draws it, edged in pale so it stands out of the dark button
    // (every colour alike, so none looks the larger for it); or, destroyed, snapped in two and faded as the board shows one taken off, its
    // outline at full strength, under an X of two red strokes of an ink brush.
    let {
        color,
        size,
        destroyed = false,
        height = 24
    }: {
        color: PyramidColor
        size: PyramidSize
        destroyed?: boolean
        // The height every glyph takes, a large pyramid's.
        height?: number
    } = $props()
    const uid = $props.id()
    const look = $derived(lookFor(TILTED_VIEW, color, size, poseOfFacing(Facing.Up)))
    const href = $derived(look ? lookUrl(look) : undefined)
    const box = $derived(look ? lookBox(look) : undefined)
    // The height every glyph takes in pyramid units, and screen pixels per unit.
    const TALL = 24 / 0.26
    const scale = $derived(height / TALL)
    // Centred on the pyramid's foot, its shadow cast off to the right spilling past the box.
    const half = $derived(box ? -box.x : 0)
    const top = $derived(box ? box.y + box.height - TALL : 0)

    // Broken as the board breaks a pyramid taken off it in the recent turns: snapped across its
    // middle, the tip end knocked askew (board/snap.ts).
    const snap = $derived(snapOf(TILTED_VIEW, size, poseOfFacing(Facing.Up)))
    // The pyramid's silhouette, for its pale edge and a destroyed one's outline.
    const outline = $derived(drawPyramid(TILTED_VIEW, color, size, poseOfFacing(Facing.Up)).outline)
    // An X of two red strokes of an ink brush (board/brush.ts), crossing over the middle of the
    // pyramid. In pyramid units.
    const slashes = $derived.by(() => {
        if (!box) return []
        const centre = { x: 0, y: box.y + box.height * 0.5 }
        const reach = box.height * 0.32
        const width = reach * 0.3
        return [
            brushStroke(
                { x: centre.x - reach * 0.9, y: centre.y - reach },
                { x: centre.x + reach * 0.9, y: centre.y + reach },
                width,
                7
            ),
            brushStroke(
                { x: centre.x + reach * 0.9, y: centre.y - reach * 1.05 },
                { x: centre.x - reach * 0.9, y: centre.y + reach * 0.95 },
                width,
                19
            )
        ]
    })
</script>

{#if box && href}
    <svg
        class="glyph"
        width={2 * half * scale}
        {height}
        viewBox="{-half} {top} {2 * half} {TALL}"
        aria-hidden="true"
    >
        {#if !destroyed}
            <polygon class="edge" points={outline}></polygon>
            <image {href} x={box.x} y={box.y} width={box.width} height={box.height}></image>
        {:else}
            <defs>
                <clipPath id="{uid}-base" clipPathUnits="userSpaceOnUse">
                    <polygon points={snap.base}></polygon>
                </clipPath>
                <clipPath id="{uid}-tip" clipPathUnits="userSpaceOnUse">
                    <polygon points={snap.tip}></polygon>
                </clipPath>
            </defs>
            <g class="broken" style:--outline={recentTone(color).line}>
                <g clip-path="url(#{uid}-base)">
                    <image {href} x={box.x} y={box.y} width={box.width} height={box.height}></image>
                    <polygon class="wash" points={outline}></polygon>
                    <polygon class="rim" points={outline}></polygon>
                </g>
                <g transform={snap.tipTransform}>
                    <g clip-path="url(#{uid}-tip)">
                        <image {href} x={box.x} y={box.y} width={box.width} height={box.height}
                        ></image>
                        <polygon class="wash" points={outline}></polygon>
                        <polygon class="rim" points={outline}></polygon>
                    </g>
                </g>
            </g>
            {#each slashes as slash, index (index)}
                <!-- A faint dark copy a touch below, so the red parts from the pyramid. -->
                <g class="ink-shadow" transform="translate(1.2 1.6)">
                    <path d={slash.body}></path>
                </g>
                <g class="ink">
                    <path class="underside" d={slash.body}></path>
                    <path d={slash.core}></path>
                    <path class="sheen" d={slash.sheen}></path>
                    {#each slash.spatter as fleck, at (at)}
                        <circle cx={fleck.x} cy={fleck.y} r={fleck.r}></circle>
                    {/each}
                </g>
            {/each}
        {/if}
    </svg>
{/if}

<style>
    .glyph {
        display: block;
        overflow: visible;
    }

    /* The pyramid's pale edge, a stroke along its silhouette drawn under it. */
    .edge {
        fill: #efe6d0;
        stroke: #efe6d0;
        stroke-width: 7;
        stroke-linejoin: round;
        opacity: 0.85;
    }

    /* Faded as the board fades a pyramid taken off, by a wash of the button's own colour over
       it rather than an opacity, which WebKit draws as a layer with hairline edges; its outline
       kept at full strength in its colour (pale for black). */
    .wash {
        fill: var(--ct-panel);
        opacity: 0.62;
    }

    /* Not "outline": Tailwind's class of that name draws a CSS outline round the element. */
    .rim {
        fill: none;
        stroke: var(--outline);
        stroke-width: 4;
        stroke-linejoin: round;
    }

    /* Red ink. */
    .ink {
        fill: #e2402e;
    }

    .ink .underside {
        fill: #a5241a;
    }

    .ink .sheen {
        fill: #ff9a7c;
        opacity: 0.8;
    }

    .ink-shadow {
        fill: rgb(20 8 12 / 0.55);
    }
</style>
