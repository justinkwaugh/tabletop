<script lang="ts">
    import { Impact, hasImpact } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Rupees from '../pieces/Rupees.svelte'
    import CardName from '../story/CardName.svelte'

    // Which of the cards a player may lose have to be paid for as they go.
    let { cardIds }: { cardIds: readonly number[] } = $props()
    const session = getGameSession()
    const leveraged = $derived(cardIds.filter((cardId) => hasImpact(cardId, Impact.Leveraged)))
</script>

{#if leveraged.length > 0}
    A Leveraged card has to be paid for as it goes:
    {#each leveraged as cardId, index (cardId)}{index > 0 ? ', ' : ''}<CardName
            {cardId}
            live
        />&nbsp;<Rupees count={session.gameState.rankOf(cardId)} size={15} />{/each}.
{/if}
