<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PlayerState from './PlayerState.svelte'

    const gameSession = getGameSession()

    // In the order the werks columns follow on the board.
    const orderedPlayers = $derived(
        gameSession.werksOrder.map((playerId) => gameSession.gameState.getPlayerState(playerId))
    )
</script>

<div class="space-y-2">
    {#each orderedPlayers as playerState (playerState.playerId)}
        <PlayerState {playerState} />
    {/each}
</div>
