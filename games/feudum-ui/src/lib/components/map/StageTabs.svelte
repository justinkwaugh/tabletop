<script lang="ts">
    import { dropOf } from '$lib/model/endRun.svelte.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import type { StageTab } from '$lib/model/stageTabs.js'
    import ScoreTab from './ScoreTab.svelte'

    /** R-6.2 */
    let {
        tabs,
        seconds,
        paintOf
    }: {
        tabs: readonly StageTab[]
        seconds: number
        paintOf: (playerId: string) => SeatPaint
    } = $props()
</script>

{#each tabs as { key, playerId, vp, text, shape, width, unit, box, three, barrel }, index (key)}
    {@const above = dropOf(seconds, index)}
    {#if above !== undefined}
        <g
            transform="translate({box.x + box.width / 2} {box.y + box.height / 2 + above * unit})"
            data-stage-tab={playerId}
        >
            <ScoreTab
                {playerId}
                paint={paintOf(playerId)}
                {vp}
                {text}
                {shape}
                {width}
                {unit}
                {three}
                {barrel}
                gold
            />
        </g>
    {/if}
{/each}
