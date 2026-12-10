<script lang="ts">
    import type { Tally } from '$lib/utils/scoreSheet.js'
    import { tallyMarks, tallyText } from '$lib/utils/tally.js'

    // Sticks and potatoes as they are chalked on a Jass slate: a stroke for a stick, a ring for a
    // potato, and a ring struck through where a stick cancels a potato. `title` gives the score in
    // numbers on hover.
    let {
        tally,
        size = 18,
        title = tallyText(tally)
    }: { tally: Tally; size?: number; title?: string } = $props()

    const Slot = 10
    const groups = $derived(tallyMarks(tally))
</script>

<span class="tally" style:--size="{size}px" {title} role="img" aria-label={tallyText(tally)}>
    {#each groups as marks, group (group)}
        <svg
            viewBox="0 0 {marks.length * Slot} 18"
            width={(marks.length * Slot * size) / 18}
            height={size}
            aria-hidden="true"
        >
            {#each marks as mark, index (index)}
                {@const x = index * Slot + Slot / 2}
                {#if mark !== 'stick'}
                    <circle
                        class="potato"
                        class:cancelled={mark === 'cancelled'}
                        cx={x}
                        cy="9"
                        r="3.6"
                    />
                {/if}
                {#if mark !== 'potato'}
                    <line
                        class="stick"
                        class:cancelled={mark === 'cancelled'}
                        x1={x}
                        x2={x}
                        y1="2"
                        y2="16"
                    />
                {/if}
            {/each}
        </svg>
    {:else}
        <span class="none">0</span>
    {/each}
</span>

<style>
    .tally {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 2px calc(var(--size) * 0.35);
        line-height: 1;
        vertical-align: middle;
    }

    svg {
        display: block;
        overflow: visible;
    }

    .stick {
        stroke: var(--stick, currentColor);
        stroke-width: 2.2;
        stroke-linecap: round;
    }

    .potato {
        fill: none;
        stroke: var(--potato, currentColor);
        stroke-width: 1.8;
    }

    /* A cancelled pair is spent: drawn in the plain ink, faded, so what is left stands out. */
    .cancelled {
        stroke: currentColor;
        opacity: 0.4;
    }

    .none {
        opacity: 0.5;
        font-weight: 600;
    }
</style>
