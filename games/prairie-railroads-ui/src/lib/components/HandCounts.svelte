<script lang="ts">
    import { CARD_KINDS, type CardCounts } from '@tabletop/prairie-railroads'
    import { CARD_LOOK } from '$lib/utils/cards.js'

    let { hand }: { hand: CardCounts } = $props()
</script>

<div class="hand" aria-label="Cards left">
    {#each CARD_KINDS as kind (kind)}
        <span class="count" class:none={hand[kind] === 0} style:background={CARD_LOOK[kind].fill}
            >{CARD_LOOK[kind].short} {hand[kind]}</span
        >
    {/each}
</div>

<style>
    .hand {
        display: flex;
        gap: 5px;
        margin: 5px 0 3px;
    }

    .count {
        border: 1px solid var(--pr-cube);
        border-radius: 3px;
        padding: 0 5px;
        font-size: 11px;
        font-weight: 700;
    }

    /* Dimmed by colour, not opacity, so no group is drawn offscreen. */
    .count.none {
        border-color: var(--pr-line);
        color: var(--pr-grid);
    }
</style>
