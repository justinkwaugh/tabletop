<script lang="ts">
    import {
        Module,
        RESERVE_PRICE_BANK_PER_PLAYER,
        reserveCard
    } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { RESERVE_ART } from '$lib/utils/art.js'
    import { modal } from '$lib/utils/modal.js'
    import { reserveCardText } from '$lib/utils/reserve.js'
    import { money } from '$lib/utils/staff.js'

    const session = getGameSession()
    const view = $derived(session.reserve)
    const prices = $derived(session.uses(Module.ReservePrices))
    const everyCard = $derived(RESERVE_PRICE_BANK_PER_PLAYER * session.gameState.players.length)
    const PRICE_MAJORITY = 'the price shown on the most cards; if prices tie, $20 wins, then $5'
    const MAJORITY = 'the number shown on the most reserve cards; in a tie, the higher number'

    function close() {
        session.reserveShown = false
    }
</script>

{#if session.reserveShown}
    <dialog
        class="detail"
        aria-label="Bank reserve"
        {@attach modal}
        onclose={close}
        onclick={(event) => {
            if (event.target === event.currentTarget) close()
        }}
    >
        <div class="fc-sheet">
            <header>
                <h2>Bank reserve</h2>
                <button type="button" class="fc-button quiet" onclick={close}>Close</button>
            </header>
            <div class="body" class:several={view.cards.length > 1}>
                {#if view.cards.length > 0}
                    <div class="cards">
                        {#each view.cards as amount, index (index)}
                            <img
                                class="art"
                                src={RESERVE_ART[amount]}
                                alt="Reserve card: {reserveCardText(amount, prices)}"
                                draggable="false"
                            />
                        {/each}
                    </div>
                {/if}
                <ul>
                    {#if prices && view.kind === 'opened'}
                        <li>The bank broke, and the reserve added {money(view.total)} to it.</li>
                        <li>
                            Food and drink now cost {money(view.unitPrice)} before each chain’s own pricing:
                            {PRICE_MAJORITY}.
                        </li>
                        <li>The game ends when the bank breaks again.</li>
                    {:else if prices && view.kind === 'seen'}
                        <li>
                            Your milestone lets you look at every card in the reserve. The cards do
                            not show who chose them{view.own === undefined
                                ? ''
                                : `; yours shows ${money(view.own)}`}.
                        </li>
                        <li>When the bank first breaks, it gains {money(view.total)}.</li>
                        <li>
                            Food and drink will then cost {money(view.unitPrice)}: {PRICE_MAJORITY}.
                        </li>
                    {:else if prices && view.kind === 'own'}
                        <li>
                            Your card adds {money(RESERVE_PRICE_BANK_PER_PLAYER)} to the bank when the
                            bank first breaks, as every chain’s card does: {money(everyCard)} in all.
                        </li>
                        <li>
                            It is also a vote for food and drink at {money(view.own)} from then on. The
                            winning price is {PRICE_MAJORITY}.
                        </li>
                        <li>The other chains’ cards stay face down until then.</li>
                    {:else if prices}
                        <li>Each chain put one card face down in the reserve.</li>
                        <li>
                            When the bank first breaks, each card adds {money(
                                RESERVE_PRICE_BANK_PER_PLAYER
                            )} to it, {money(everyCard)} in all, and food and drink cost {PRICE_MAJORITY}.
                        </li>
                    {:else if view.kind === 'opened'}
                        <li>
                            The bank broke, and these cards added {money(view.total)} to it.
                        </li>
                        <li>Every CEO now has {view.ceoSlots} slots: {MAJORITY}.</li>
                        <li>The game ends when the bank breaks again.</li>
                    {:else if view.kind === 'seen'}
                        <li>
                            Your milestone lets you look at every card in the reserve. The cards do
                            not show who chose them{view.own === undefined
                                ? ''
                                : `; yours adds ${money(view.own)}`}.
                        </li>
                        <li>
                            When the bank first breaks, the cards add {money(view.total)} to it.
                        </li>
                        <li>Every CEO will then have {view.ceoSlots} slots: {MAJORITY}.</li>
                    {:else if view.kind === 'own'}
                        <li>
                            Your card adds {money(view.own)} to the bank when the bank first breaks.
                        </li>
                        <li>
                            It counts for {reserveCard(view.own).ceoSlots} CEO slots. From then on every
                            CEO has {MAJORITY}.
                        </li>
                        <li>The other chains’ cards stay face down until then.</li>
                    {:else}
                        <li>Each chain put one card face down in the reserve.</li>
                        <li>
                            When the bank first breaks, the cards add their money to it, and every
                            CEO has {MAJORITY}.
                        </li>
                    {/if}
                </ul>
            </div>
        </div>
    </dialog>
{/if}

<style>
    .detail {
        width: min(94vw, 600px);
    }
    .body {
        display: flex;
        gap: 16px;
        align-items: flex-start;
    }
    .body.several {
        flex-direction: column;
        align-items: stretch;
    }
    .cards {
        display: flex;
        flex-shrink: 0;
        flex-wrap: wrap;
        justify-content: center;
        gap: 8px;
    }
    .art {
        width: 210px;
        border: 2px solid var(--fc-ink);
        border-radius: 8px;
    }
    .several .art {
        width: min(104px, calc((100% - 32px) / 5));
        border-radius: 6px;
    }
    ul {
        flex: 1;
        min-width: 0;
        margin: 0;
        padding-left: 18px;
        list-style: disc;
        font-size: 15px;
        line-height: 1.35;
    }
    li + li {
        margin-top: 4px;
    }
    @media (max-width: 520px) {
        .body {
            flex-direction: column;
            align-items: stretch;
        }
        .art {
            width: 150px;
        }
    }
</style>
