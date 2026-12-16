<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Company from './Company.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    const order = $derived.by(() => {
        const playing = gameState.turnManager.turnOrder
        const out = gameState.players
            .map((player) => player.playerId)
            .filter((playerId) => !playing.includes(playerId))
        return [...playing, ...out]
    })
</script>

<div class="checks">
    {#each order as playerId (playerId)}
        <Company {playerId} />
    {/each}
</div>

<style>
    .checks {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 4px 8px 14px;
    }
</style>
