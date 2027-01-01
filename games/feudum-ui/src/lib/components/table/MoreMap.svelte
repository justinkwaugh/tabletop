<script lang="ts">
    import type { BoundingBox } from '@tabletop/common'
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import type { ViewEdge } from '$lib/model/edgeGlows.js'
    import { edgesOverAsked, edgesWithMore, EdgeShade } from '$lib/model/tableEdges.js'
    import { followTable, untilStill, type TableView } from '$lib/utils/tableView.js'

    let { viewport, asked }: { viewport: HTMLElement; asked: readonly BoundingBox[] } = $props()

    let edges = $state.raw<readonly ViewEdge[]>([])
    let bare = $state.raw<readonly ViewEdge[]>([])

    const follow: Attachment<HTMLElement> = () =>
        untrack(() =>
            followTable(viewport, (view) => {
                const next = edgesWithMore(view)
                if (next.join() !== edges.join()) {
                    edges = next
                }
            })
        )

    const clearTheAsked: Attachment<HTMLElement> = () => {
        const boxes = asked
        return untrack(() => {
            let shown: TableView | undefined
            const still = untilStill(() => {
                bare = shown ? edgesOverAsked(shown, boxes) : []
            })
            const stop = followTable(viewport, (view) => {
                shown = view
                still.moved()
            })
            return () => {
                stop()
                still.stop()
            }
        })
    }
</script>

<div class="contents" {@attach follow} {@attach clearTheAsked}>
    {#each edges as edge (edge)}
        <div
            class="more {edge}"
            style:--across="{EdgeShade.across}px"
            style:--down="{EdgeShade.down}px"
            aria-hidden="true"
            data-more-map={edge}
        >
            <div class="shade" class:bare={bare.includes(edge)} data-more-shade></div>
        </div>
    {/each}
</div>

<style>
    .more {
        position: absolute;
        pointer-events: none;
        background: linear-gradient(
            to var(--in),
            rgb(243 226 184 / 0.75) 0 1.5px,
            transparent 1.5px
        );
    }

    .shade {
        position: absolute;
        inset: 0;
        background: linear-gradient(
            to var(--in),
            transparent 0 1.5px,
            rgb(8 5 14 / 0.9) 1.5px,
            rgb(8 5 14 / 0.55) 35%,
            transparent
        );
        transition: opacity 0.2s;
    }

    .bare {
        opacity: 0;
    }

    @media (prefers-reduced-motion: reduce) {
        .shade {
            transition: none;
        }
    }

    .left,
    .right {
        inset-block: 0;
        width: var(--across);
    }

    .top,
    .bottom {
        inset-inline: 0;
        height: var(--down);
    }

    .left {
        --in: right;

        left: 0;
    }

    .right {
        --in: left;

        right: 0;
    }

    .top {
        --in: bottom;

        top: 0;
    }

    .bottom {
        --in: top;

        bottom: 0;
    }
</style>
