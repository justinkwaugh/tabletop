<script lang="ts">
    import { GOOD_NAMES, STOCK_GOODS, goodsTotal, noGoods } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { goodsText } from '$lib/utils/describe.js'
    import { cardName, shortName } from '$lib/utils/staff.js'
    import GoodIcon from '../GoodIcon.svelte'
    import StaffCard from '../staff/StaffCard.svelte'

    const session = getGameSession()
    const tickets = $derived(session.tickets)
    const order = $derived.by(() => {
        const goods = noGoods()
        for (const ticket of tickets) if (ticket.chosen) goods[ticket.chosen] += ticket.amount
        return goods
    })
    const buyers = $derived(session.buyers)
    const held = $derived(
        session.myPlayerId ? session.gameState.getPlayerState(session.myPlayerId).goods : undefined
    )
    const stocked = $derived(STOCK_GOODS.filter((good) => (held?.[good] ?? 0) > 0))
    const option = $derived(session.drinkOption)
</script>

{#if held && tickets.length + buyers.length > 0}
    <div class="fc-row stock">
        <span class="fc-label">Your stock</span>
        {#each stocked as good (good)}
            <GoodIcon {good} size={22} count={held[good]} />
        {:else}
            <span class="fc-soft">Nothing</span>
        {/each}
    </div>
{/if}
{#if tickets.length > 0}
    <div class="tickets">
        {#each tickets as ticket (ticket.employee.id)}
            <div class="ticket">
                <span class="who fc-caps">{shortName(ticket.employee.type)}</span>
                <span class="choices">
                    {#each ticket.goods as good (good)}
                        <button
                            type="button"
                            class="fc-chip"
                            class:on={ticket.chosen === good}
                            disabled={!session.canAct}
                            aria-pressed={ticket.chosen === good}
                            aria-label="{cardName(
                                ticket.employee.type
                            )}: {ticket.amount} {GOOD_NAMES[good]}"
                            onclick={() => session.order(ticket.employee.id, good)}
                        >
                            <GoodIcon {good} size={22} count={ticket.amount} />
                        </button>
                    {/each}
                </span>
            </div>
        {/each}
    </div>
    <div class="fc-row ask">
        <p class="fc-prompt">
            {#if goodsTotal(order) > 0}
                Adds {goodsText(order)} to your stock.
            {:else if tickets.length === 1}
                Choose what the {cardName(tickets[0].employee.type)} adds to your stock.
            {:else}
                Choose what each of them adds to your stock.
            {/if}
        </p>
        <button
            type="button"
            class="fc-button"
            disabled={!session.canAct || session.kitchenOrders.length === 0}
            onclick={() => session.produce()}>Produce</button
        >
    </div>
{/if}
{#if buyers.length > 0}
    <div class="fc-row">
        <span class="fc-label">Buyers</span>
        <span class="cards">
            {#each buyers as buyer (buyer.id)}
                <StaffCard
                    card={buyer.type}
                    chosen={buyer.id === session.buyer?.id}
                    disabled={!session.canAct}
                    onpress={() => session.chooseActor(buyer.id)}
                />
            {/each}
        </span>
    </div>
    <div class="fc-row ask">
        <p class="fc-prompt">
            {#if !session.buyer}
                Choose a buyer to send out for drinks.
            {:else if session.drinkOptions.length === 0}
                <span class="fc-warn">No drinks are within this buyer’s reach.</span>
            {:else if option}
                Brings back {goodsText(option.drinks)}.
                {#if session.routeRefused}
                    <span class="fc-warn"
                        >No route skips that drink: a buyer drives its full range and collects at
                        every drink source it passes.</span
                    >
                {:else if session.drinkOptions.length > 1}
                    <span class="fc-soft"
                        >Choose a drink to add it to the route, or a checked one to leave it out.</span
                    >
                {/if}
            {:else}
                Choose a marked drink on the map to plan the route.
            {/if}
        </p>
        <button
            type="button"
            class="fc-button"
            disabled={!session.canAct || !option}
            onclick={() => session.collectDrinks()}>Collect</button
        >
    </div>
{/if}
{#if tickets.length === 0 && buyers.length === 0}
    <p class="fc-prompt">Nobody is left to cook or fetch drinks.</p>
{/if}

<style>
    .fc-prompt {
        margin: 0;
    }
    .stock {
        gap: 4px 14px;
        font-size: 17px;
    }
    .stock .fc-soft {
        font-size: 15px;
    }
    .tickets {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 8px;
    }
    .ticket {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 3px 4px 3px 9px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 8px;
        background: var(--fc-paper-deep);
    }
    .who {
        font-size: 13px;
        max-width: 78px;
        line-height: 1;
    }
    .choices {
        display: flex;
        gap: 4px;
    }
    .choices .fc-chip {
        min-height: 32px;
        padding: 2px 7px;
    }
    .cards {
        display: flex;
        flex-wrap: wrap;
        gap: 10px 9px;
        padding-top: 3px;
        --staff-width: 64px;
    }
</style>
