<script lang="ts">
    import { TOPPLES, isTopple, topplesGone } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()
    const state = $derived(session.gameState)
    const seen = $derived(
        topplesGone(state) +
            state.market.flat().filter((card) => card && isTopple(card.cardId)).length +
            (state.topple === undefined ? 0 : 1)
    )
    const hidden = $derived(TOPPLES.length - seen)
</script>

<header>
    <h2>Market</h2>
    <p>
        {state.deck.remaining}
        {state.deck.remaining === 1 ? 'card' : 'cards'} to come{#if hidden > 0}, {hidden}
            {hidden === 1 ? 'Topple' : 'Topples'} among them{/if}
    </p>
</header>

<style>
    header {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        gap: 10px;
        min-height: 54px;
        padding: 8px 6px 6px;
    }
    h2 {
        margin: 0;
        font-family: var(--pp-display);
        font-size: 21px;
        font-weight: 400;
        line-height: 1.1;
        color: var(--pp-ivory);
    }
    p {
        flex: 1;
        margin: 0;
        font-size: 13.5px;
        color: var(--pp-dim);
    }
    @media (max-width: 639px) {
        header {
            min-height: 42px;
            padding: 3px 6px;
        }
    }
</style>
