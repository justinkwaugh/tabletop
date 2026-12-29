<script lang="ts">
    import {
        ActionType,
        definitionOf,
        Exposure,
        gaskMisarDefinition,
        suitCategory,
        suitOf,
        type Suit
    } from '@tabletop/vira'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { capitalized, suitName } from '$lib/utils/cardFaces.js'
    import { bidText, categoryName, pinnarText } from '$lib/utils/contractText.js'
    import SuitIcon from './SuitIcon.svelte'

    // The suits the bid allows, each with what it pays; in a gask 0 to 4 bid plain, the misär too.
    const gameSession = getGameSession()
    const state = $derived(gameSession.gameState)
    const bid = $derived(state.bid)
    const preference = $derived(suitOf(state.preferenceCard))
    const mayPlayMisar = $derived(gameSession.canTake(ActionType.DeclareMisar))
    const misar = $derived(
        bid && mayPlayMisar ? gaskMisarDefinition(definitionOf(bid.contract)) : undefined
    )
    const tricks = $derived.by(() => {
        const definition = bid ? definitionOf(bid.contract) : undefined
        return definition?.kind === 'suit' ? definition.tricks : undefined
    })

    function payText(suit: Suit): string {
        if (!bid) {
            return ''
        }
        const definition = definitionOf(bid.contract)
        const category = suitCategory(suit, preference)
        const pinnar = definition.kind === 'suit' ? definition.pinnar[category] : definition.pinnar
        return `${categoryName(category)} · ${pinnarText(pinnar)}`
    }
</script>

<div class="panel">
    <p>
        {#if misar}
            Choose trumps for {bid ? bidText(bid) : 'your contract'} and take {tricks} tricks with 13
            cards, or choose misär and take no trick with {misar.cards} cards{misar.exposure ===
            Exposure.Ouverte
                ? ', your hand laid face up'
                : ''}. Then discard down to that hand.
        {:else}
            Choose trumps{state.turned.length > 0 ? ' from the cards turned up' : ''} for {bid
                ? bidText(bid)
                : 'your contract'}:
        {/if}
    </p>
    <div class="buttons">
        {#each gameSession.trumpChoices as suit (suit)}
            <button type="button" class="choice suit" onclick={() => gameSession.nameTrump(suit)}>
                <span class="icon"><SuitIcon {suit} /></span>
                {capitalized(suitName(suit))}
                <span class="detail">{payText(suit)}</span>
            </button>
        {/each}
        {#if misar}
            <button type="button" class="choice misar" onclick={() => gameSession.declareMisar()}>
                Misär
                <span class="detail">No trumps · {pinnarText(misar.pinnar)}</span>
            </button>
        {/if}
    </div>
</div>
