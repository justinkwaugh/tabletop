<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CardTicker } from '$lib/animators/cardTicker.js'
    import PlayerTray from './PlayerTray.svelte'

    const session = getGameSession()
    const ticker = new CardTicker(session)
</script>

<!-- Room round the cards for the turn's brass rim, which stands outside the card. -->
<div class="flex flex-col gap-3 p-2" {@attach ticker.attach}>
    {#each session.gameState.players as playerState (playerState.playerId)}
        <PlayerTray {playerState} {ticker} />
    {/each}
</div>
