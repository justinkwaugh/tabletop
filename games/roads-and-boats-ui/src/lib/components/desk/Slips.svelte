<script lang="ts">
    import {
        Phase,
        tileOf,
        type Exchange,
        type Goods,
        type TradeOffer
    } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PHASE_VERBS } from '$lib/words/landWords.js'
    import GoodsRow from '../ui/GoodsRow.svelte'
    import Icon from '../ui/Icon.svelte'
    import Name from '../ui/Name.svelte'
    import Slip from '../ui/Slip.svelte'

    // What others want from the player, and what they still have to be waited for.
    const session = getGameSession()
    const { trade, exchange, order, production, construction } = session

    const me = $derived(session.me?.playerId)
    const { heldUpBy } = $derived(order)
    const elsewhere = $derived(session.chosen('held') !== undefined)
    const ahead = $derived.by(() => {
        if (elsewhere) return heldUpBy
        if (exchange.asking) return exchange.ahead
        if (session.cargo.hand) return session.cargo.ahead
        if (session.working === Phase.Production) return production.ahead
        return session.working === Phase.Building ? construction.ahead : []
    })
    const others = $derived(ahead.filter((playerId) => playerId !== me))
    const isStillProducing = $derived.by(() => {
        const held = session.chosen('held')
        return held !== undefined && session.aheadOn(held.uncontested).length === 0
    })
    const news = $derived.by(() => {
        const many = others.length > 1
        if (isStillProducing)
            return many ? 'are still producing there.' : 'is still producing there.'
        return `may still come ${elsewhere ? 'there' : 'here'} first.`
    })

    const forMe = ({ toId }: TradeOffer) => toId === me
    const tileFor = ({ transporterId }: Exchange) =>
        tileOf(session.gameState.transporter(transporterId).place)
    const gives = ({ handovers, otherId }: Exchange) =>
        handovers.filter(({ to }) => to === otherId).flatMap(({ goods }) => goods)
    const takes = ({ handovers, otherId }: Exchange) =>
        handovers.filter(({ from }) => from === otherId).flatMap(({ goods }) => goods)
    const ferries = ({ handovers, otherId }: Exchange) =>
        handovers
            .filter(({ from, to }) => from !== otherId && to !== otherId)
            .flatMap(({ goods }) => goods)
</script>

{#snippet yesOrNo(accepts: () => void, declines: () => void, can: boolean)}
    <button type="button" class="rb-button" aria-label="Decline" onclick={declines}
        ><Icon name="close" size={20} weight={3.4} /></button
    >
    <button
        type="button"
        class="rb-button"
        class:ink={can}
        disabled={!can}
        aria-label="Accept"
        onclick={accepts}><Icon name="check" size={22} weight={3.4} /></button
    >
{/snippet}

{#snippet swap(give: Goods, take: Goods)}
    <span class="swap">
        {#if give.length > 0}<GoodsRow goods={give} size={28} />{/if}
        {#if take.length > 0}for <GoodsRow goods={take} size={28} />{/if}
    </span>
{/snippet}

{#snippet bargain(asked: Exchange)}
    {@const given = gives(asked)}
    {@const taken = takes(asked)}
    {@const ferried = ferries(asked)}
    {@render swap(given, taken)}
    {#if ferried.length > 0}ferries <GoodsRow goods={ferried} size={28} />{/if}
{/snippet}

{#snippet show(asked: Exchange)}
    {@const tile = tileFor(asked)}
    {#if session.focus !== tile}
        <button type="button" class="rb-button" onclick={() => session.lookAt(tile)}>Show</button>
    {/if}
{/snippet}

{#if !session.isViewingHistory && !session.over}
    <div class="slips">
        {#each trade.offers as offer (offer.id)}
            {#if forMe(offer)}
                <Slip>
                    <Name playerId={offer.fromId} /> gives {@render swap(offer.give, offer.take)}
                    {#snippet actions()}{@render yesOrNo(
                            () => void trade.answer(offer, true),
                            () => void trade.answer(offer, false),
                            trade.canAccept(offer)
                        )}{/snippet}
                </Slip>
            {:else if offer.fromId === me}
                <Slip>
                    You offered <Name playerId={offer.toId} />
                    {@render swap(offer.give, offer.take)}
                    {#snippet actions()}
                        {#if trade.open}<button
                                type="button"
                                class="rb-button"
                                onclick={() => trade.withdraw(offer)}>Withdraw</button
                            >{/if}
                    {/snippet}
                </Slip>
            {:else}
                <Slip>
                    <Name playerId={offer.fromId} /> offered <Name playerId={offer.toId} />
                    {@render swap(offer.give, offer.take)}
                </Slip>
            {/if}
        {/each}
        {#each exchange.toAnswer as asked (asked.id)}
            {@const first = exchange.heldUpBy(asked)}
            <Slip>
                <Name playerId={asked.fromId} /> gives {@render bargain(asked)}
                {#if first.includes(me ?? '') && session.me}<small
                        >Finish {PHASE_VERBS[session.me.phase]} first.</small
                    >{:else if first.length > 0}<small
                        >{#each first as playerId (playerId)}<Name {playerId} />{' '}{/each}comes
                        first.</small
                    >{/if}
                {#snippet actions()}
                    {@render show(asked)}
                    {@render yesOrNo(
                        () => void exchange.answer(asked, true),
                        () => void exchange.answer(asked, false),
                        first.length === 0
                    )}
                {/snippet}
            </Slip>
        {/each}
        {#each exchange.asked as asked (asked.id)}
            <Slip>
                You asked <Name playerId={asked.toId} />: {@render bargain(asked)}
                {#snippet actions()}
                    {@render show(asked)}
                    <button type="button" class="rb-button" onclick={() => exchange.withdraw(asked)}
                        >Withdraw</button
                    >
                {/snippet}
            </Slip>
        {/each}
        {#if exchange.asking && session.me && ahead.includes(session.me.playerId)}
            <Slip>Finish {PHASE_VERBS[session.me.phase]} first.</Slip>
        {/if}
        {#if others.length > 0}
            <Slip>
                {#each others as playerId (playerId)}<Name {playerId} />{/each}
                {news}
                {#snippet actions()}
                    {#if elsewhere}
                        <button
                            type="button"
                            class="rb-button"
                            onclick={() => order.playElsewhere()}>Play elsewhere</button
                        >
                    {/if}
                    {#if order.mayWait}
                        <button type="button" class="rb-button ink" onclick={() => order.wait()}
                            >Wait</button
                        >
                    {:else if order.toAnnounce.length > 0}
                        <button
                            type="button"
                            class="rb-button ink"
                            onclick={() => session.lookAt(order.toAnnounce[0])}
                            >Your manager first</button
                        >
                    {/if}
                {/snippet}
            </Slip>
        {/if}
        {#if order.waiting.length > 0}
            <Slip>
                {#each order.waiting as playerId (playerId)}<Name {playerId} />{/each}
                {order.waiting.length > 1 ? 'wait' : 'waits'} to hear whether the order of play stands.
                {#snippet actions()}
                    <button type="button" class="rb-button" onclick={() => order.call()}
                        >New order</button
                    >
                    <button type="button" class="rb-button ink" onclick={() => order.letStand()}
                        >It stands</button
                    >
                {/snippet}
            </Slip>
        {/if}
    </div>
{/if}

<style>
    .slips {
        display: grid;
        flex: none;
        gap: 5px;
        padding: 0 6px;
        pointer-events: none;
    }

    .swap {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    small {
        width: 100%;
        font-size: 14px;
        color: var(--rb-warn);
    }

    :global(.rb-column) .slips:has(> :global(*)) {
        padding: 8px;
        border-bottom: 2.5px solid var(--rb-ink);
        background: var(--rb-board-low);
    }
</style>
