<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PlayerTray from './PlayerTray.svelte'

    const session = getGameSession()
</script>

<!-- Room above and right of the cards for the turn token, which overhangs its card's corner. -->
<div class="flex flex-col gap-3 pt-[10px] pr-[10px]">
    {#each session.gameState.players as playerState (playerState.playerId)}
        <PlayerTray {playerState} />
    {/each}
</div>
