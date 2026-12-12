<svelte:options namespace="svg" />

<script lang="ts">
    import { LOOK_SHEET } from '$lib/board/pieceLooks.js'
    import { lookSheetReady } from '$lib/board/lookSheet.svelte.js'

    // Where the board's animator shows a turning bird's look (animators/birdPose.ts): it places
    // the window on the sheet and turns the group round it. Hidden at rest, and absent until the
    // sheet is ready.
    let { class: className }: { class?: string } = $props()
</script>

{#if lookSheetReady()}
    <g class="turning {className}" style="display: none">
        <svg>
            <image href={LOOK_SHEET.url} width={LOOK_SHEET.width} height={LOOK_SHEET.height}
            ></image>
        </svg>
    </g>
{/if}

<style>
    svg {
        overflow: hidden;
        pointer-events: none;
    }
</style>
