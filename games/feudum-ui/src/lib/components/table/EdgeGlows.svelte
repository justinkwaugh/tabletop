<script lang="ts">
    import type { BoundingBox } from '@tabletop/common'
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import {
        edgeGlows,
        EdgeGlowSize,
        type EdgeGlow,
        type GlowColumns,
        type GlowSource
    } from '$lib/model/edgeGlows.js'
    import { followTable, type TableView } from '$lib/utils/tableView.js'

    let {
        lit,
        viewport,
        columns
    }: {
        lit: readonly GlowSource[]
        viewport: HTMLElement
        columns?: GlowColumns
    } = $props()

    let shown = $state.raw<TableView>()
    let isAsked = $derived(lit.length > 0)

    /**
     * New rings, or boards of another size, come while a change of size is being told, when a new
     * follower may not begin to watch the view's.
     */
    const follow: Attachment<HTMLElement> = () =>
        isAsked ? untrack(() => followTable(viewport, (view) => (shown = view))) : undefined

    const glowsIn = (view: TableView): readonly EdgeGlow[] => {
        const { scale } = view
        const inView = ({ x, y, width, height }: BoundingBox): BoundingBox => ({
            x: (x - view.x) * scale,
            y: (y - view.y) * scale,
            width: width * scale,
            height: height * scale
        })
        const rings = lit.map(({ drawn, past, ...ring }) => ({
            ...inView(ring),
            ...(past ? { past } : {}),
            ...(drawn ? { drawn: inView(drawn) } : {})
        }))
        return edgeGlows(rings, { width: view.width * scale, height: view.height * scale }, columns)
    }
    let glows = $derived(isAsked && shown ? glowsIn(shown) : [])
</script>

<div class="contents" {@attach follow}>
    {#each glows as { edge, at, off = 0 }, index (index)}
        <div
            class="glow {edge}"
            style:--at="{at}px"
            style:--off="{off}px"
            style:--deep="{EdgeGlowSize.deep}px"
            style:--long="{EdgeGlowSize.long}px"
            aria-hidden="true"
            data-edge-glow={edge}
        ></div>
    {/each}
</div>

<style>
    .glow {
        position: absolute;
        pointer-events: none;
        background: radial-gradient(
            ellipse at var(--from),
            var(--feudum-edge-glow) 0,
            color-mix(in srgb, var(--feudum-edge-glow) 60%, transparent) 35%,
            transparent 70%
        );
    }

    .left,
    .right {
        top: calc(var(--at) - var(--long) / 2);
        width: var(--deep);
        height: var(--long);
    }

    .top,
    .bottom {
        left: calc(var(--at) - var(--long) / 2);
        width: var(--long);
        height: var(--deep);
    }

    .left {
        --from: left;

        left: var(--off);
    }

    .right {
        --from: right;

        right: var(--off);
    }

    .top {
        --from: top;

        top: 0;
    }

    .bottom {
        --from: bottom;

        bottom: var(--foot-covered, 0px);
    }
</style>
