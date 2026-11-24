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

    // A share to offer, or the railroad to build (or to build for the player).
    function choiceFor(railroadId: RailroadId) {
        const shortName = railroadDefinition(railroadId).shortName
        if (offerable.includes(railroadId)) {
            return {
                label: `Offer a ${shortName} share`,
                onchoose: () => gameSession.offerShare(railroadId, false)
            }
        }
        if (gameSession.railroadChoices.includes(railroadId)) {
            return {
                label: `Choose ${shortName}`,
                onchoose: () => gameSession.selectRailroad(railroadId)
            }
        }
        return undefined
    }

    // The railroad up for auction, or the one building (or picked to build for the player).
    function isSelected(railroadId: RailroadId): boolean {
        return (
            gameSession.gameState.auction?.railroadId === railroadId ||
            gameSession.buildingRailroad === railroadId ||
            (gameSession.delegating && gameSession.selectedRailroad === railroadId)
        )
    }
</script>

<section class="railroads" aria-label="Railroads">
    {#each RAILROADS as railroad (railroad.id)}
        <RailroadCard
            railroadId={railroad.id}
            selected={isSelected(railroad.id)}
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
