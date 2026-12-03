<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PlayerState from './PlayerState.svelte'

    const gameSession = getGameSession()

    // Turn order, starting from the viewer's own seat unless every seat is at this table.
    const order: readonly string[] = $derived.by(() => {
        const turnOrder = gameSession.gameState.turnManager.turnOrder
        const me = gameSession.myPlayerId
        const index = me ? turnOrder.indexOf(me) : -1
        if (gameSession.primaryGame.hotseat || index < 0) {
            return turnOrder
        }
        return [...turnOrder.slice(index), ...turnOrder.slice(0, index)]
    })
</script>

<div class="players">
    {#each order as playerId (playerId)}
        <PlayerState {playerId} />
    {/each}
</div>

<style>
    /* Room round each ticket for its certificate frame, which is drawn outside it. */
    .players {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 6px;
    }
</style>
