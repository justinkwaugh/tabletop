<script lang="ts">
    import { RAILROADS, type RailroadId } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { shareOfferChoices } from '$lib/utils/auction.js'
    import { railroadDefinition } from '$lib/utils/railroads.js'
    import RailroadCard from './RailroadCard.svelte'

    const gameSession = getGameSession()

    const offerable = $derived(
        shareOfferChoices(gameSession.gameState, gameSession.shareOffers).treasury.map(
            (offer) => offer.railroadId
        )
    )

    function choiceFor(railroadId: RailroadId) {
        if (!offerable.includes(railroadId)) {
            return undefined
        }
        return {
            label: `Offer a ${railroadDefinition(railroadId).shortName} share`,
            onchoose: () => gameSession.offerShare(railroadId, false)
        }
    }
</script>

<section class="railroads" aria-label="Railroads">
    {#each RAILROADS as railroad (railroad.id)}
        <RailroadCard
            railroadId={railroad.id}
            selected={gameSession.gameState.auction?.railroadId === railroad.id}
            choice={choiceFor(railroad.id)}
        />
    {/each}
</section>

<style>
    .railroads {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
        align-items: start;
    }
</style>
