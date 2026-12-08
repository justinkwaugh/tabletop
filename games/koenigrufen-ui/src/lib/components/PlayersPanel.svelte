<script lang="ts">
    import { CustomFont } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Sriracha from '$lib/fonts/Sriracha-Regular.woff2'
    import CardStyleToggle from './CardStyleToggle.svelte'
    import PlayerPanel from './PlayerPanel.svelte'

    const gameSession = getGameSession()
</script>

<CustomFont fontFamily="Koenigrufen Pen" url={Sriracha} format="woff2" fontWeight="400" />

<div class="space-y-2">
    {#each gameSession.seatsFromMe as playerId (playerId)}
        <PlayerPanel {playerId} />
    {/each}
    <CardStyleToggle />
</div>
