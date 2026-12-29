<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { sortHand } from '$lib/utils/handOrder.js'
    import Card from './Card.svelte'

    // The cards I discarded this hand, mine to look at until the first card is led.
    const gameSession = getGameSession()
    const cards = $derived(
        sortHand(gameSession.shownDiscards, gameSession.gameState.trump, gameSession.handHighToLow)
    )
</script>

{#if cards.length > 0}
    <section class="discards" aria-label="Your discards">
        <span class="label">Your discards <span class="note">· until play starts</span></span>
        <div class="cards">
            {#each cards as cardId (cardId)}
                <div class="slot" {@attach gameSession.cardPlaces.discardedCard(cardId)}>
                    <Card {cardId} />
                </div>
            {/each}
        </div>
    </section>
{/if}

<style>
    .discards {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 4px;
    }

    .label {
        font-size: 0.72rem;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #e8c35a;
    }

    .note {
        font-weight: 400;
        letter-spacing: normal;
        text-transform: none;
        opacity: 0.75;
    }

    .cards {
        --card-w: var(--discard-w, 44px);
        display: flex;
    }

    /* Overlapped like a small hand, each index still showing. */
    .slot + .slot {
        margin-left: calc(var(--card-w) * -0.6);
    }
</style>
