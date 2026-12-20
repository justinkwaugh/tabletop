<script lang="ts">
    import {
        Module,
        RESERVE_PRICE_BANK_PER_PLAYER,
        reserveChoices
    } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { RESERVE_ART } from '$lib/utils/art.js'
    import { reserveCardText } from '$lib/utils/reserve.js'
    import { money } from '$lib/utils/staff.js'

    const session = getGameSession()
    const prices = $derived(session.uses(Module.ReservePrices))
</script>

<div class="fc-panel">
    <p class="fc-prompt ask">Choose one card to put face down in the bank reserve.</p>
    <p class="fc-soft ask why">
        {#if prices}
            When the bank first breaks, it gains {money(RESERVE_PRICE_BANK_PER_PLAYER)} for each chain.
            From then on food and drink cost the price shown on the most cards. If prices tie, $20 wins,
            then $5.
        {:else}
            When the bank first breaks, the cards add their money to it. Every CEO then has the
            number of slots shown on the most cards; in a tie, the higher number.
        {/if}
    </p>
    <div class="fc-row cards">
        {#each reserveChoices(session.rules) as amount (amount)}
            <button
                type="button"
                class="reserve"
                disabled={!session.canAct}
                aria-label="Reserve card: {reserveCardText(amount, prices)}"
                onclick={() => session.chooseReserve(amount)}
            >
                <img src={RESERVE_ART[amount]} alt="" draggable="false" />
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
