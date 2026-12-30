<script lang="ts">
    import { isDrawTiles, MachineState } from '@tabletop/cannes'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import TurnLines from '../history/TurnLines.svelte'
    import Name from '../ui/Name.svelte'

    const session = getGameSession()
    const { actions } = $derived(session)
    const start = $derived(
        session.machineState === MachineState.DrawingTiles
            ? actions.length
            : actions.findLastIndex(isDrawTiles) + 1
    )
    const playerId = $derived(session.gameState.turnManager.currentTurn()?.playerId)
</script>

<div class="wait">
    {#if playerId}
        <p><Name {playerId} /> so far this turn</p>
        <div class="lines"><TurnLines actions={actions.slice(start)} /></div>
    {/if}
</div>

<style>
    .wait {
        display: grid;
        gap: 5px;
        font-size: 16px;
    }

    /* Opens at the latest line. */
    .lines {
        display: flex;
        flex-direction: column-reverse;
        max-height: 116px;
        padding-bottom: 5px;
        overflow: hidden auto;
        scrollbar-width: none;
    }

    p {
        margin: 0;
        font-weight: 600;
        color: var(--cn-quiet);
    }
</style>
