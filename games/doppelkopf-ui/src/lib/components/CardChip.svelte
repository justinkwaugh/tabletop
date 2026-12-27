<script lang="ts">
    // A card named in running text, as a small card-coloured chip, so every player can spot it at a
    // glance (Königrufen's card chips).
    import { card } from '@tabletop/doppelkopf'
    import { cardLabel, cardTitle, isRed } from '$lib/utils/cardText.js'

    let { cardId }: { cardId: string } = $props()

    const red = $derived(isRed(card(cardId).suit))
    const label = $derived(cardTitle(cardId))
</script>

<span class="chip" class:red role="img" aria-label={label} title={label}>{cardLabel(cardId)}</span>

<style>
    .chip {
        display: inline-block;
        padding: 1px 7px 0;
        border: 1px solid #b9ae95;
        border-bottom: 2px solid rgb(0 0 0 / 0.45);
        border-radius: 5px;
        background: #f7f3ec;
        background-clip: padding-box;
        color: #1b1b1b;
        font-size: 1.1em;
        font-weight: 800;
        line-height: 1.2;
        white-space: nowrap;
    }

    .chip.red {
        color: #c62828;
    }
</style>
