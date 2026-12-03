<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { SwapAnimator } from '$lib/animators/swapAnimator.svelte.js'
    import { ScoreTicker } from '$lib/animators/scoreTicker.svelte.js'
    import PlayerTray from './PlayerTray.svelte'

    const session = getGameSession()
    const swap = new SwapAnimator(session)
    const ticker = new ScoreTicker(session)
</script>

<div class="flex flex-col gap-3" {@attach swap.attach} {@attach ticker.attach}>
    {#each session.gameState.players as playerState (playerState.playerId)}
        <PlayerTray {playerState} {swap} {ticker} />
    {/each}
</div>
