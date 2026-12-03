<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { SwapAnimator } from '$lib/animators/swapAnimator.svelte.js'
    import PlayerTray from './PlayerTray.svelte'

    const session = getGameSession()
    const swap = new SwapAnimator(session)
</script>

<div class="flex flex-col gap-3" {@attach swap.attach}>
    {#each session.gameState.players as playerState (playerState.playerId)}
        <PlayerTray {playerState} {swap} />
    {/each}
</div>
