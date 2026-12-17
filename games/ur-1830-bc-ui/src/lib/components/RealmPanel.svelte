<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import NationCards from './board/NationCards.svelte'
    import TreasuryCharts from './printed/TreasuryCharts.svelte'

    const session = getGameSession()
    const colorOf = (playerId: string) => session.colors.getPlayerColor(playerId)
    const nameOf = (playerId: string) => session.nameOf(playerId)
</script>

<!-- The rest of the printed board, at a size to read: the states' treasury charts and the
     independent nations. -->
<div class="realm">
    <section>
        <h2>States</h2>
        <TreasuryCharts
            gameState={session.gameState}
            {colorOf}
            {nameOf}
            operating={session.turnKingdomId}
            onSpotlight={(kingdomId) => (session.spotlight = kingdomId && { kingdomId })}
        />
    </section>
    <section>
        <h2>Nations</h2>
        <NationCards
            gameState={session.gameState}
            {colorOf}
            {nameOf}
            onSpotlight={(nationId) => (session.spotlight = nationId && { nationId })}
        />
    </section>
</div>

<style>
    .realm {
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding: 6px 6px 12px;
    }
    h2 {
        margin: 0 0 6px;
        color: var(--ur-text);
        font-family: 'Ur Cinzel', serif;
        font-size: 15px;
        font-weight: 800;
        letter-spacing: 0.04em;
    }
</style>
