<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import type { Look } from '$lib/board/looks.js'
    import { CAPSTONE_OUTLINE } from '$lib/board/capstoneOutline.js'
    import PieceIcon from './PieceIcon.svelte'

    // A capstone of the set: drawn while it is in the reserve, a dashed outline once played. Both
    // stay drawn, one over the other, so the capstone can rise out of its place as it is played.
    let {
        look,
        gone,
        height,
        place
    }: { look: Look; gone: boolean; height: number; place?: Attachment<HTMLElement> } = $props()
</script>

<span class="slot" class:gone {@attach place}>
    <svg
        class="dashed"
        data-part="outline"
        viewBox="{look.x} {look.y} {look.width} {look.height}"
        {height}
        width={(height * look.width) / look.height}
        aria-hidden="true"
    >
        <path d={CAPSTONE_OUTLINE} vector-effect="non-scaling-stroke"></path>
    </svg>
    <span class="piece" data-part="piece"><PieceIcon {look} {height} /></span>
</span>

<style>
    .slot {
        display: inline-grid;
        flex-shrink: 0;
    }

    .slot > * {
        grid-area: 1 / 1;
        display: flex;
    }

    .dashed {
        opacity: 0;
    }

    .gone .dashed {
        opacity: 1;
    }

    .gone .piece {
        opacity: 0;
    }

    .dashed path {
        fill: none;
        stroke: var(--tak-ink-quiet);
        stroke-width: 1.25px;
        stroke-dasharray: 3 2.5;
    }
</style>
