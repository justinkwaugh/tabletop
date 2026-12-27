<script lang="ts">
    import {
        ACTIONS_PER_TURN,
        REGIME_NAMES,
        availableSpecials,
        isFree,
        marketSlots
    } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { askRow } from '$lib/utils/describe.js'
    import StoryParts from '../story/StoryParts.svelte'
    import EndTurn from './EndTurn.svelte'
    import OfferCard from './OfferCard.svelte'
    import Panel from './Panel.svelte'

    const session = getGameSession()
    const state = $derived(session.gameState)
    const left = $derived(state.turn.actionsLeft)
    const specials = $derived(
        session.myPlayerId ? availableSpecials(state, session.myPlayerId) : []
    )
    const free = $derived(specials.filter(({ action }) => isFree(state, action)))
    const stuck = $derived(
        session.myState?.hand.length === 0 &&
            marketSlots(state.market).every(({ card }) => session.buyProblem(card.cardId))
    )
    const refusal = $derived(
        session.latestAnswer && !session.latestAnswer.agreed ? session.latestAnswer : undefined
    )
</script>

<Panel>
    {#snippet prompt()}
        <span class="pips" aria-hidden="true">
            {#each { length: ACTIONS_PER_TURN }, index (index)}
                <svg viewBox="0 0 16 16" width="15" height="15">
                    <path class:taken={index < ACTIONS_PER_TURN - left} d="M8 1 15 8 8 15 1 8Z"
                    ></path>
                </svg>
            {/each}
        </span>
        {#if left === 0}
            Your actions are taken.
        {:else if !session.mustAct}
            You may take {left === 1 ? 'one more action' : `${left} actions`}.
        {:else if state.turn.taken > ACTIONS_PER_TURN - left}
            Take one or two more actions.
        {:else}
            Take {left === 1 ? 'one more action' : `${left} actions`}.
        {/if}
    {/snippet}
    {#snippet detail()}
        {#if refusal}
            <b>{session.nameOf(refusal.playerId)}</b> refused{' '}<StoryParts
                row={refusal.metadata ? askRow(refusal.metadata.ask) : []}
            />.
        {:else if left === 0 && free.length > 0}
            Under the {REGIME_NAMES[state.regime]} regime you can still use the actions framed in black
            for free.
        {:else if left > 0 && stuck}
            You have nothing to buy, play or discard{session.mustAct
                ? ', so use one of your cards'
                : ', and may end your turn'}.
        {:else if left > 0}
            Buy a card from the market, play or discard one from your hand, or use one of your
            cards.
        {/if}
    {/snippet}
    {#each session.offers as offer (JSON.stringify(offer.ask))}
        <OfferCard {offer} />
    {/each}
    {#snippet buttons()}
        {#if !session.mustAct}
            <EndTurn quiet={free.length > 0 || left > 0} />
        {/if}
    {/snippet}
</Panel>

<style>
    .pips {
        display: inline-flex;
        gap: 1px;
        margin-right: 4px;
        vertical-align: -1px;
    }
    path {
        fill: none;
        stroke: var(--pp-camel);
        stroke-width: 1.4;
    }
    path.taken {
        fill: var(--pp-camel);
    }
</style>
