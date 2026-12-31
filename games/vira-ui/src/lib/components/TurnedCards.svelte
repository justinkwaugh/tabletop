<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { capitalized, suitName } from '$lib/utils/cardFaces.js'
    import Card from './Card.svelte'
    import CardBack from './CardBack.svelte'

    // Turné, vingel, tringel: the cards turned up for trumps lie face up in the middle of the
    // table until the declarer draws them. The turned-card animator flips them over from the stock.
    const gameSession = getGameSession()
    const state = $derived(gameSession.gameState)
    // Trumps are named from the cards on the table, not from cards still flying in.
    const caption = $derived(
        state.trump !== undefined && state.turned.length > 0
            ? `Turned up for trumps: ${suitName(state.trump)} are named`
            : 'Turned up for trumps'
    )
</script>

<div class="turned" aria-label="Turned up for trumps">
    <div class="cards">
        {#each gameSession.shownTurned as cardId (cardId)}
            <div class="turned-card" {@attach gameSession.cardPlaces.turnedCard(cardId)}>
                <div class="flip" data-flip>
                    <div class="face"><Card {cardId} /></div>
                    <div class="face back"><CardBack /></div>
                </div>
            </div>
        {/each}
    </div>
    <p class="caption">{capitalized(caption)}</p>
</div>

<style>
    .turned {
        --card-w: 96px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
    }

    .cards {
        display: flex;
        gap: 16px;
    }

    /* The animator owns the card's transform (its flight) and the inner flip's rotation; the
       back face shows while the card is turned away. */
    .turned-card {
        perspective: 600px;
    }

    .flip {
        position: relative;
        transform-style: preserve-3d;
    }

    .face {
        backface-visibility: hidden;
    }

    .back {
        position: absolute;
        inset: 0;
        transform: rotateY(180deg);
    }

    .caption {
        padding: 3px 12px;
        border-radius: 999px;
        background: rgb(0 0 0 / 0.35);
        color: #f1e7cf;
        font-size: 0.9rem;
        font-weight: 600;
    }
</style>
