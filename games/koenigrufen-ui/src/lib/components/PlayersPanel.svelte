<script lang="ts">
    import { CustomFont } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ArchitectsDaughter from '$lib/fonts/ArchitectsDaughter-Regular.woff2'
    import CardStyleToggle from './CardStyleToggle.svelte'
    import PlayerPanel from './PlayerPanel.svelte'

    const gameSession = getGameSession()
</script>

<CustomFont fontFamily="Koenigrufen Pen" url={ArchitectsDaughter} format="woff2" fontWeight="400" />

<div class="space-y-2">
    {#each gameSession.seatsFromMe as playerId (playerId)}
        <PlayerPanel {playerId} />
    {/each}
    <CardStyleToggle />
</div>
