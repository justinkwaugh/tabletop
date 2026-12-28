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
        bitmap = false,
        front = false,
        below
    }: {
        color: PyramidColor
        size: PyramidSize
        pose: PyramidPose
        view: BoardView
        // Shown at rest as its pre-rendered look (board/looks.ts), as on the board.
        bitmap?: boolean
        // Only the part in front of a pyramid nested inside it, as its `front` look is drawn.
        front?: boolean
        // The pyramid this one is nested on, at the same spot.
        below?: { size: PyramidSize; pose: PyramidPose }
    } = $props()

    const uid = $props.id()
    const inside = `hw-nest-in-${uid}`
    const outside = `hw-nest-out-${uid}`

    // Over the pyramid it is nested on, only this one's front: its far walls and edges are behind
    // that pyramid, which they would otherwise be drawn over. Everywhere else, all of it.
    const belowOutline = $derived(
        below ? drawPyramid(view, color, below.size, below.pose).outline : undefined
    )
    const belowPath = $derived(
        belowOutline === undefined ? undefined : `M${belowOutline.replaceAll(' ', 'L')}Z`
    )
    // Far beyond any pyramid, so cutting the one below out of it leaves all the rest.
    const AROUND = 'M-10000 -10000H10000V10000H-10000Z'

    const resting = $derived(bitmap ? lookFor(view, color, size, pose) : undefined)
    const restingFront = $derived(
        bitmap && belowOutline !== undefined ? lookFor(view, color, size, pose, true) : undefined
    )
    const href = $derived(resting ? LOOK_URLS[resting.look.name] : undefined)
    const frontHref = $derived(restingFront ? LOOK_URLS[restingFront.look.name] : undefined)
    // Drawn as vectors until the looks have arrived, as an image yet to arrive draws nothing.
    const box = $derived(
        resting &&
            href &&
            lookArrived(href) &&
            (belowOutline === undefined || (frontHref && lookArrived(frontHref)))
            ? lookBox(resting.look)
            : undefined
    )
    const fetchOwnLook: Attachment = () => {
        if (href !== undefined) fetchLook(href, 'high')
        if (frontHref !== undefined) fetchLook(frontHref, 'high')
    }
    const drawing = $derived(box ? undefined : drawPyramid(view, color, size, pose))
    // A piece turning in flight keeps the same elements in every pose, so the board's animator can
    // draw its frames straight onto them.
    const slots = $derived(
        drawing ? pyramidSlots(drawing, color, pose.kind === 'turning', front) : []
    )
    const frontSlots = $derived(
        drawing && belowOutline !== undefined ? pyramidSlots(drawing, color, false, true) : []
    )
</script>

{#snippet vectors(list: typeof slots)}
    {#each list as slot, index (index)}
        {#if slot.tag === 'polygon'}
            <polygon {...slot.attrs}></polygon>
        {:else if slot.tag === 'path'}
            <path {...slot.attrs}></path>
        {:else}
            <circle {...slot.attrs}></circle>
        {/if}
    {/each}
{/snippet}

{#if belowPath !== undefined}
    <defs>
        <clipPath id={inside}><path d={belowPath}></path></clipPath>
        <clipPath id={outside}><path d="{AROUND}{belowPath}" clip-rule="evenodd"></path></clipPath>
    </defs>
{/if}
{#if resting && box}
    <g class="pyramid" {@attach fetchOwnLook}>
        {#if restingFront && frontHref}
            <image
                {href}
                x={box.x}
                y={box.y - resting.rise}
                width={box.width}
                height={box.height}
                clip-path="url(#{outside})"
            ></image>
            <image
                href={frontHref}
                x={box.x}
                y={box.y - restingFront.rise}
                width={box.width}
                height={box.height}
                clip-path="url(#{inside})"
            ></image>
        {:else}
            <image {href} x={box.x} y={box.y - resting.rise} width={box.width} height={box.height}
            ></image>
        {/if}
    </g>
{:else if drawing}
    <g class="pyramid" {@attach fetchOwnLook}>
        {#if belowPath !== undefined}
            <g clip-path="url(#{outside})">{@render vectors(slots)}</g>
            <g clip-path="url(#{inside})">{@render vectors(frontSlots)}</g>
        {:else}
            {@render vectors(slots)}
        {/if}
    </g>
{/if}
