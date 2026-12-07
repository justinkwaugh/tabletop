<script lang="ts">
    import { MachineState } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PhaseTrack from './PhaseTrack.svelte'
    import WaitingBox from './WaitingBox.svelte'
    import WaitingView from './WaitingView.svelte'
    import RoundEnd from './RoundEnd.svelte'
    import DevelopStage from './DevelopStage.svelte'
    import CapacityStage from './CapacityStage.svelte'
    import SellStage from './SellStage.svelte'

    const gameSession = getGameSession()

    const machineState = $derived(gameSession.gameState.machineState)
</script>

<!-- While a press saves, everything here but the confirm sits under a light veil: the round-end
     summary's button, or the turn's controls. -->
{#if gameSession.roundEnd}
    <div class="acting" class:busy={gameSession.busy} aria-busy={gameSession.busy}>
        <RoundEnd end={gameSession.roundEnd} />
    </div>
{:else if gameSession.sellView}
    <div class="acting" class:busy={gameSession.busy} aria-busy={gameSession.busy}>
        <SellStage />
    </div>
{:else if gameSession.myLiveTurn && machineState === MachineState.Developing}
    <div class="acting" class:busy={gameSession.busy} aria-busy={gameSession.busy}>
        <DevelopStage />
    </div>
{:else if gameSession.myLiveTurn && machineState === MachineState.ExpandingCapacity}
    <div class="acting" class:busy={gameSession.busy} aria-busy={gameSession.busy}>
        <CapacityStage />
    </div>
{:else if gameSession.waiting}
    <WaitingBox waiting={gameSession.waiting} />
{:else}
    <div class="panel">
        <PhaseTrack />
        {#if !gameSession.myLiveTurn}
            <WaitingView />
        {/if}
    </div>
{/if}

<style>
    .panel {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        padding: 6px 12px 8px;
        color: #232d36;
        font-family: 'LW Baskerville', Georgia, serif;
    }

    .acting {
        display: contents;
    }

    /* The veil: a light layer over each control's own colours, with no hover or press. */
    .busy :global(:is(button, label):not(.saving)) {
        position: relative;
        pointer-events: none;
    }

    .busy :global(:is(button, label):not(.saving))::after {
        content: '';
        position: absolute;
        inset: -2px;
        border-radius: inherit;
        background: rgba(240, 244, 247, 0.62);
    }
</style>
