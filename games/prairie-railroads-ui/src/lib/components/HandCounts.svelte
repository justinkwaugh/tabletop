<script lang="ts">
    import { CARD_KINDS, type CardCounts } from '@tabletop/prairie-railroads'
    import { CARD_LOOK } from '$lib/utils/cards.js'

    let { hand }: { hand: CardCounts } = $props()
</script>

<div class="hand" aria-label="Cards left">
    {#each CARD_KINDS as kind (kind)}
        <span class="count" class:none={hand[kind] === 0}>{CARD_LOOK[kind].short} {hand[kind]}</span
        >
    {/each}
</div>

<style>
    .hand {
        display: flex;
        gap: 3px;
        margin-left: auto;
    }

    .count {
        border: 1px solid var(--pr-line);
        border-radius: 4px;
        padding: 1px 5px;
        background: var(--pr-pill);
        color: var(--pr-ink);
        font-size: 11px;
        font-weight: 700;
        white-space: nowrap;
    }

    /* Dimmed by colour, not opacity, so no group is drawn offscreen. */
    .count.none {
        color: var(--pr-grid);
    }
</style>
