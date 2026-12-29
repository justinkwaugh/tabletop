<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import type { PyramidSize } from '@tabletop/card-territory'
    import {
        drawPyramid,
        pyramidSlots,
        type PyramidColor,
        type PyramidPose
    } from '../board/pyramid.js'
    import type { BoardView } from '../board/view.js'
    import { lookBox, lookFor } from '../board/looks.js'
    import { LOOK_URLS } from '../board/lookUrls.js'
    import { fetchLook, lookArrived } from '../board/lookImages.js'

    let {
        color,
        size,
        pose,
        view,
        bitmap = false
    }: {
        color: PyramidColor
        size: PyramidSize
        pose: PyramidPose
        view: BoardView
        // Shown at rest as its pre-rendered look (board/looks.ts), as on the board.
        bitmap?: boolean
    } = $props()

    const look = $derived(bitmap ? lookFor(view, color, size, pose) : undefined)
    const href = $derived(look ? LOOK_URLS[look.name] : undefined)
    // Drawn as vectors until the look has arrived, as an image yet to arrive draws nothing.
    const box = $derived(look && href && lookArrived(href) ? lookBox(look) : undefined)
    const fetchOwnLook: Attachment = () => {
        if (href !== undefined) fetchLook(href, 'high')
    }
    const drawing = $derived(box ? undefined : drawPyramid(view, color, size, pose))
    // A pyramid turning keeps the same elements in every pose, so the board's animator can draw
    // its frames straight onto them.
    const slots = $derived(drawing ? pyramidSlots(drawing, color, pose.kind === 'turning') : [])
</script>

{#if box}
    <g class="pyramid" {@attach fetchOwnLook}>
        <image {href} x={box.x} y={box.y} width={box.width} height={box.height}></image>
    </g>
{:else if drawing}
    <g class="pyramid" {@attach fetchOwnLook}>
        <polygon class="shadow" points={drawing.shadow}></polygon>
        <g class="slots">
            {#each slots as slot, index (index)}
                {#if slot.tag === 'polygon'}
                    <polygon {...slot.attrs}></polygon>
                {:else}
                    <path class:pip={slot.pip} {...slot.attrs}></path>
                {/if}
            {/each}
        </g>
    </g>
{/if}

<style>
    .shadow {
        fill: rgb(10 5 20 / 0.32);
    }

    /* A flavour that moves a pyramid's pips itself hides these (animators/powerScene.ts). */
    .pip {
        opacity: var(--pips, 1);
    }
</style>
