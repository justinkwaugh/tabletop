<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CardTicker } from '$lib/animators/cardTicker.js'
    import PlayerTray from './PlayerTray.svelte'

    const session = getGameSession()
    const ticker = new CardTicker(session)
    // After Svelte has written the counts of each state shown.
    $effect(() => ticker.shows(session.gameState))
</script>

<!-- Room round the cards for the turn's brass rim, which stands outside the card. -->
<div class="flex flex-col gap-3 p-2" {@attach ticker.attach}>
    {#each session.gameState.players as playerState (playerState.playerId)}
        <PlayerTray {playerState} {ticker} />
    {/each}
</div>
