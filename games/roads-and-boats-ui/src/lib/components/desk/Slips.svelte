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
    import { lostWords } from '$lib/words/planWords.js'
    import DeedLine from '../history/DeedLine.svelte'
    import Icon from '../ui/Icon.svelte'
    import Names from '../ui/Names.svelte'
    import Slip from '../ui/Slip.svelte'
    import Bargain from './Bargain.svelte'
    import WaitingList from './WaitingList.svelte'

    const session = getGameSession()
    const { trade, exchange, order, planning } = session

    const me = $derived(session.me?.playerId)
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
        {#if planning.trouble}
            {@const { action, tile, spoiler, mayLeaveOut, waiting } = planning.trouble}
            <Slip stacked>
                <b class="reason stopped">Your plan stopped</b>
                {#if spoiler}<span class="reason"><DeedLine action={spoiler} named /></span>{/if}
                <span class="reason">{lostWords(session.gameState, action)}</span>
                {#if waiting.count > 0}
                    <details>
                        <summary
                            >{waiting.count === 1
                                ? '1 planned step is waiting'
                                : `${waiting.count} planned steps are waiting`}</summary
                        >
                        <WaitingList steps={waiting.steps} />
                    </details>
                {/if}
                {#snippet actions()}
                    {#if tile !== undefined && session.focus !== tile}
                        <button type="button" class="rb-button" onclick={() => session.lookAt(tile)}
                            >Show</button
                        >
                    {/if}
                    {#if mayLeaveOut}
                        <button
                            type="button"
                            class="rb-button ink"
                            onclick={() => planning.leaveOut()}>Leave it out</button
                        >
                    {/if}
                {/snippet}
            </Slip>
        {/if}
        {#if planning.lastTakenOut}
            <Slip>
                <span class="reason">Undo took this out of your plan:</span>
                <WaitingList steps={planning.lastTakenOut.steps} />
                {#snippet actions()}
                    <button
                        type="button"
                        class="rb-button"
                        aria-label="Close"
                        onclick={() => planning.dismissTakenOut()}
                        ><Icon name="close" size={20} weight={3.4} /></button
                    >
                {/snippet}
            </Slip>
        {/if}
        {#each trade.offers as offer (offer.id)}
            {#if forMe(offer) && trade.canAnswer}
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
            {@const { ahead, undecided } = exchange.holdersOf(asked)}
            <Slip>
                {@render bargain(asked)}
                {#if session.me && ahead.includes(session.me.playerId)}<small
                        >You have to finish {PHASE_VERBS[session.me.phase]} first.</small
                    >{:else if ahead.length > 0}<small
                        ><Names playerIds={ahead} />
                        {ahead.length === 1 ? 'has' : 'have'} to finish first.</small
                    >{:else if undecided.length > 0}<small
                        ><Names playerIds={undecided} /> can still ask for a new order of play.</small
                    >{/if}
                {#snippet actions()}
                    {@render show(asked)}
                    {#if exchange.canAnswer}{@render yesOrNo(
                            () => void exchange.answer(asked, true),
                            () => void exchange.answer(asked, false),
                            exchange.isFree(asked)
                        )}{/if}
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
        {#if exchange.asking && session.me && order.mustFinish}
            <Slip>You have to finish {PHASE_VERBS[session.me.phase]} first.</Slip>
        {/if}
        {#if order.reasons.length > 0}
            {@const asksToo = order.mayWait && order.mayCall && order.waiting.length === 0}
            <Slip stacked={asksToo || order.reasons.length > 1}>
                {#each order.reasons as { playerIds, words } (words)}
                    <span class="reason"><Names {playerIds} /> {words}</span>
                {/each}
                {#if asksToo}<small class="quiet"
                        >If you wait, you can no longer ask for a new order.</small
                    >{/if}
                {#snippet actions()}
                    {#if order.isHeldElsewhere}
                        <button
                            type="button"
                            class="rb-button"
                            onclick={() => order.playElsewhere()}>Play elsewhere</button
                        >
                    {/if}
                    {#if asksToo}
                        <button type="button" class="rb-button" onclick={() => order.call()}
                            >New order</button
                        >
                    {/if}
                    {#if order.mayWait}
                        <button
                            type="button"
                            class="rb-button"
                            class:ink={order.toAnnounce.length === 0}
                            onclick={() => order.wait()}>Wait</button
                        >
                    {/if}
                    {#if order.toAnnounce.length > 0}
                        <button
                            type="button"
                            class="rb-button ink"
                            onclick={() => session.lookAt(order.toAnnounce[0])}
                            >Show your manager</button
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

    .quiet {
        color: var(--rb-quiet);
    }

    .reason {
        width: 100%;
    }

    .stopped {
        font: 900 19px/1.1 var(--rb-cut);
    }

    details {
        width: 100%;
    }

    summary {
        padding: 5px 0;
        color: var(--rb-quiet);
        text-decoration: underline;
        text-underline-offset: 3px;
        cursor: pointer;
        touch-action: manipulation;
    }

    summary:focus-visible {
        outline: 3px solid var(--rb-quiet);
        outline-offset: 1px;
    }

    :global(.rb-column) .slips:has(> :global(*)) {
        padding: 8px;
        border-bottom: 2.5px solid var(--rb-ink);
        background: var(--rb-board-low);
    }
</style>
