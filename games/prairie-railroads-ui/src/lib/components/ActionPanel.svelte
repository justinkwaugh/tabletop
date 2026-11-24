<script lang="ts">
    import { MachineState } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import RailroadBadge from './RailroadBadge.svelte'
    import WaitingView from './WaitingView.svelte'

    const gameSession = getGameSession()

    const state = $derived(gameSession.gameState)
    const machineState = $derived(state.machineState)
</script>

<div class="panel">
    {#if gameSession.isViewingHistory || !gameSession.canAct}
        <WaitingView />
    {:else if machineState === MachineState.Bidding}
        <p class="prompt">Bid or pass.</p>
    {:else if machineState === MachineState.FreeBuild && state.freeBuild}
        <p class="prompt">
            Lay the <RailroadBadge railroadId={state.freeBuild.railroadId} /> free first segment: choose
            a lit segment.
        </p>
    {:else if machineState === MachineState.ChoosingCard}
        <p class="prompt">Play a card or draw.</p>
    {:else if machineState === MachineState.ChoosingGrowth}
        <p class="prompt">Choose a city to grow.</p>
    {:else if machineState === MachineState.ConstructingTrack || machineState === MachineState.DelegatedBuild}
        {#if gameSession.delegating && gameSession.selectedRailroad && gameSession.delegateBuilders.length > 1}
            <p class="prompt">
                Who builds for <RailroadBadge railroadId={gameSession.selectedRailroad} />?
            </p>
        {:else if gameSession.delegating}
            <p class="prompt">Choose a railroad to build for you.</p>
        {:else if !gameSession.selectedRailroad}
            <p class="prompt">Choose a railroad to build.</p>
        {:else}
            <p class="prompt">
                Build for <RailroadBadge railroadId={gameSession.selectedRailroad} />: choose a lit
                segment or box.
            </p>
        {/if}
    {:else if machineState === MachineState.OfferingStock}
        <p class="prompt">Choose a share to offer.</p>
    {:else}
        <WaitingView />
    {/if}
</div>

<style>
    .panel {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-height: 64px;
        padding: 12px 14px;
    }

    .prompt {
        margin: 0;
        font-size: 15px;
        font-weight: 600;
    }

    @media (max-width: 639px) {
        .panel {
            padding: 10px;
        }

        .prompt {
            font-size: 14px;
        }
    }
</style>
