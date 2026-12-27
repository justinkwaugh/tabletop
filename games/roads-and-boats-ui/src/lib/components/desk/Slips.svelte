<script lang="ts">
    import {
        ActionType,
        mergeGoods,
        tileOf,
        type Exchange,
        type Handover,
        type TradeOffer
    } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PHASE_VERBS } from '$lib/words/landWords.js'
    import Icon from '../ui/Icon.svelte'
    import Names from '../ui/Names.svelte'
    import Slip from '../ui/Slip.svelte'
    import Bargain from './Bargain.svelte'

    const session = getGameSession()
    const { trade, exchange, order } = session

    const me = $derived(session.me?.playerId)
    const { ahead } = $derived(order)
    const others = $derived(ahead.filter((playerId) => playerId !== me))
    const news = $derived.by(() => {
        const isOne = others.length === 1
        if (exchange.asking) return `${isOne ? 'has' : 'have'} to finish first.`
        const ahead = `${isOne ? 'is' : 'are'} ahead of you and`
        if (order.isHeldByProducers) return `${ahead} still producing there.`
        return `${ahead} could still come ${order.isHeldElsewhere ? 'there' : 'here'}.`
    })

    const forMe = ({ toId }: TradeOffer) => toId === me
    const tileFor = ({ transporterId }: Exchange) =>
        tileOf(session.gameState.transporter(transporterId).place)
    const goodsIn = (handovers: readonly Handover[]) =>
        mergeGoods(...handovers.map(({ goods }) => goods))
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

{#snippet bargain({ fromId, toId, otherId, handovers }: Exchange)}
    <Bargain
        {fromId}
        {toId}
        give={goodsIn(handovers.filter(({ to }) => to === otherId))}
        take={goodsIn(handovers.filter(({ from }) => from === otherId))}
        ferry={goodsIn(handovers.filter(({ from, to }) => from !== otherId && to !== otherId))}
    />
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
                    <Bargain {...offer} />
                    {#snippet actions()}{@render yesOrNo(
                            () => void trade.answer(offer, true),
                            () => void trade.answer(offer, false),
                            trade.canAccept(offer)
                        )}{/snippet}
                </Slip>
            {:else if offer.fromId === me}
                <Slip>
                    <Bargain {...offer} />
                    {#snippet actions()}
                        {#if trade.open}<button
                                type="button"
                                class="rb-button"
                                onclick={() => trade.withdraw(offer)}>Withdraw</button
                            >{/if}
                    {/snippet}
                </Slip>
            {:else}
                <Slip><Bargain {...offer} /></Slip>
            {/if}
        {/each}
        {#each exchange.toAnswer as asked (asked.id)}
            {@const first = exchange.heldUpBy(asked)}
            <Slip>
                {@render bargain(asked)}
                {#if session.me && first.includes(session.me.playerId)}<small
                        >You have to finish {PHASE_VERBS[session.me.phase]} first.</small
                    >{:else if first.length > 0}<small
                        ><Names playerIds={first} />
                        {first.length === 1 ? 'has' : 'have'} to finish first.</small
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
                {@render bargain(asked)}
                {#snippet actions()}
                    {@render show(asked)}
                    {#if session.canAct(ActionType.WithdrawExchange)}<button
                            type="button"
                            class="rb-button"
                            onclick={() => exchange.withdraw(asked)}>Withdraw</button
                        >{/if}
                {/snippet}
            </Slip>
        {/each}
        {#if exchange.asking && session.me && ahead.includes(session.me.playerId)}
            <Slip>You have to finish {PHASE_VERBS[session.me.phase]} first.</Slip>
        {/if}
        {#if others.length > 0}
            <Slip>
                <Names playerIds={others} />
                {news}
                {#snippet actions()}
                    {#if order.isHeldElsewhere}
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
                            >Go to your manager</button
                        >
                    {/if}
                {/snippet}
            </Slip>
        {/if}
        {#if order.waiting.length > 0}
            <Slip>
                <Names playerIds={order.waiting} />
                {order.waiting.length > 1 ? 'are' : 'is'} waiting for you to decide on the order of play.
                {#snippet actions()}
                    <button type="button" class="rb-button" onclick={() => order.call()}
                        >New order</button
                    >
                    <button type="button" class="rb-button ink" onclick={() => order.letStand()}
                        >Keep order</button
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
