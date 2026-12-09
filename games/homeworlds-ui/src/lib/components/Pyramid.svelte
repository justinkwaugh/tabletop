<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import type { PyramidColor, PyramidSize } from '@tabletop/homeworlds'
    import { drawPyramid, pyramidSlots, type PyramidPose } from '$lib/board/pyramid.js'
    import type { BoardView } from '$lib/board/view.js'
    import { lookBox, lookFor } from '$lib/board/looks.js'
    import { LOOK_URLS } from '$lib/board/lookUrls.js'
    import { fetchLook, lookArrived } from '$lib/board/lookImages.js'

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

    const resting = $derived(bitmap ? lookFor(view, color, size, pose) : undefined)
    const href = $derived(resting ? LOOK_URLS[resting.look.name] : undefined)
    // Drawn as vectors until the look has arrived, as an image yet to arrive draws nothing.
    const box = $derived(resting && href && lookArrived(href) ? lookBox(resting.look) : undefined)
    const fetchOwnLook: Attachment = () => {
        if (href !== undefined) fetchLook(href, 'high')
    }
    const drawing = $derived(box ? undefined : drawPyramid(view, color, size, pose))
    // A piece turning in flight keeps the same elements in every pose, so the board's animator can
    // draw its frames straight onto them.
    const slots = $derived(drawing ? pyramidSlots(drawing, color, pose.kind === 'turning') : [])
</script>

{#if resting && box}
    <g class="pyramid" {@attach fetchOwnLook}>
        <image {href} x={box.x} y={box.y - resting.rise} width={box.width} height={box.height}
        ></image>
    </g>
{:else if drawing}
    <g class="pyramid" {@attach fetchOwnLook}>
        {#each slots as slot, index (index)}
            {#if slot.tag === 'polygon'}
                <polygon {...slot.attrs}></polygon>
            {:else if slot.tag === 'path'}
                <path {...slot.attrs}></path>
            {:else}
                <circle {...slot.attrs}></circle>
            {/if}
        {/each}
    </g>
{/if}
