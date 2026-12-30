<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PlayerCard from './PlayerCard.svelte'

    const session = getGameSession()
    const players = $derived(
        session.gameState.turnManager.turnOrder.map((playerId) =>
            session.gameState.getPlayerState(playerId)
        )
    )
</script>

<div>
    {#each players as player (player.playerId)}<PlayerCard {player} />{/each}
</div>

<style>
    div {
        display: grid;
        gap: 15px;
        padding: 13px 12px 14px;
    }
</style>
