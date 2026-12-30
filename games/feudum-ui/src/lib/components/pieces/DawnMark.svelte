<script lang="ts">
    import type { ScoreColumn } from '$lib/model/dawnScores.js'
    import { CrownPath, ShieldPath, StarPath } from '$lib/utils/pieceShapes.js'
    import TileFace from './TileFace.svelte'

    /** R-4.12.1, R-4.9.2 */
    let { of, size }: { of: ScoreColumn; size: number } = $props()
</script>

{#if of === 'landscapes'}
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
        <TileFace faceShown epoch={1} landscape="orchard" />
    </svg>
{:else}
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
        {#if of === 'ranks'}
            <path d={StarPath} fill="var(--feudum-accent-light)" stroke="var(--feudum-ink)"></path>
        {:else if of === 'regions'}
            <path
                d={ShieldPath}
                fill="var(--feudum-parchment)"
                stroke="var(--feudum-ink)"
                stroke-width="1.2"
            ></path>
        {:else}
            <path
                d={CrownPath}
                fill="var(--feudum-decline)"
                stroke="var(--feudum-parchment)"
                stroke-width="1.2"
            ></path>
        {/if}
    </svg>
{/if}
