<script lang="ts">
    import { RESERVE_CARDS } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { RESERVE_ART } from '$lib/utils/art.js'

    const session = getGameSession()
</script>

<div class="fc-panel">
    <p class="fc-prompt ask">Choose one card to put face down in the bank reserve.</p>
    <p class="fc-soft ask why">
        When the bank first breaks, the cards add their money to it. Every CEO then has the number
        of slots shown on the majority of the cards, or the higher number on a tie.
    </p>
    <div class="fc-row cards">
        {#each RESERVE_CARDS as card (card.amount)}
            <button
                type="button"
                class="reserve"
                disabled={!session.canAct}
                aria-label="Add ${card.amount}; the CEO gets {card.ceoSlots} slots"
                onclick={() => session.chooseReserve(card.amount)}
            >
                <img src={RESERVE_ART[card.amount]} alt="" draggable="false" />
            </button>
        {/each}
    </div>
</div>

<style>
    .ask {
        align-self: center;
        text-align: center;
        text-wrap: balance;
    }
    .why {
        margin: -4px 0 0;
        font-size: 13.5px;
    }
    .cards {
        justify-content: center;
    }
    .reserve {
        width: 96px;
        padding: 0;
        border: 2px solid var(--fc-ink);
        border-radius: 8px;
        background: none;
        overflow: hidden;
        cursor: pointer;
    }
    .reserve:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }
    img {
        display: block;
        width: 100%;
        aspect-ratio: 292 / 463;
        object-fit: cover;
    }
</style>
