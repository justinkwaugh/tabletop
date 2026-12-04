<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CardAnimator } from '$lib/animators/cardAnimator.svelte.js'
    import { ScoreTicker } from '$lib/animators/scoreTicker.svelte.js'
    import PlayerTray from './PlayerTray.svelte'

    const session = getGameSession()
    const cards = new CardAnimator(session)
    const ticker = new ScoreTicker(session)
</script>

<div class="flex flex-col gap-3" {@attach cards.attach} {@attach ticker.attach}>
    {#each session.gameState.players as playerState (playerState.playerId)}
        <PlayerTray {playerState} {cards} {ticker} />
    {/each}
</div>
