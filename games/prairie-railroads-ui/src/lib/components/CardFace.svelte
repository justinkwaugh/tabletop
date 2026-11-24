<script lang="ts">
    import type { CardInPlay } from '@tabletop/prairie-railroads'
    import { CARD_LOOK } from '$lib/utils/cards.js'

    let { card, small = false }: { card: CardInPlay; small?: boolean } = $props()

    const look = $derived(CARD_LOOK[card.kind])
</script>

<span class="card" class:small style:background={look.fill}>
    <b>{look.short}</b>
    <span>{look.name}</span>
    {#if card.drawn}<em>drawn</em>{/if}
</span>

<style>
    .card {
        display: inline-flex;
        flex: none;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: 62px;
        height: 80px;
        border: 2px solid var(--pr-ink);
        border-radius: 7px;
        font-size: 10px;
        line-height: 1.15;
        text-align: center;
    }

    b {
        font-size: 20px;
        letter-spacing: 0.04em;
    }

    em {
        margin-top: 3px;
        border-radius: 3px;
        padding: 0 4px;
        background: var(--pr-ink);
        color: var(--pr-panel);
        font-style: normal;
        font-weight: 700;
    }

    .small {
        width: 48px;
        height: 60px;
        font-size: 8px;
    }

    .small b {
        font-size: 15px;
    }
</style>
