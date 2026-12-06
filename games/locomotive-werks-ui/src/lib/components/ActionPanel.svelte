<script lang="ts">
    import { MachineState } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PhaseTrack from './PhaseTrack.svelte'
    import WaitingView from './WaitingView.svelte'
    import RoundReview from './RoundReview.svelte'
    import CapacityPlanner from './CapacityPlanner.svelte'
    import DevelopChoices from './DevelopChoices.svelte'
    import SaleList from './SaleList.svelte'
    import ConfirmButton from './ConfirmButton.svelte'
    import { locomotiveData } from '@tabletop/locomotive-werks'
    import { locomotiveName } from '$lib/utils/locomotives.js'

    const gameSession = getGameSession()

    const state = $derived(gameSession.gameState)
    const machineState = $derived(state.machineState)
    const plannedIncome = $derived(
        gameSession.plannedShipments.reduce((sum, shipment) => sum + shipment.income, 0)
    )
    const firstSale = $derived(gameSession.buyAndShip && state.sellingRound?.number === 1)
    const doneLabel = $derived(
        `${firstSale ? 'Done, on to selling' : 'Done buying'}${
            gameSession.plannedSpend > 0 ? ` · $${gameSession.plannedSpend}` : ''
        }`
    )
</script>

<div class="panel">
    <PhaseTrack review={gameSession.roundReview} />
    {#if !gameSession.roundReview && !gameSession.myLiveTurn}
        <WaitingView />
    {:else}
        <!-- While a press saves, everything here but the confirm sits under a light veil: the
             round review's Next and Skip, or the turn's controls. -->
        <div class="acting" class:busy={gameSession.busy} aria-busy={gameSession.busy}>
            {#if gameSession.roundReview}
                <RoundReview review={gameSession.roundReview} />
            {:else if machineState === MachineState.Developing}
                {@const chosen = gameSession.chosenLocomotive}
                {@const rollsFor = gameSession.chosenRollsFor}
                <p class="prompt">
                    {#if gameSession.developTargets.length > 0}
                        Choose a locomotive to develop. You have ${gameSession.myCash}.
                    {:else}
                        You can afford no locomotive to develop.
                    {/if}
                </p>
                <DevelopChoices />
                {#if chosen && rollsFor}
                    <p class="note">
                        Developing it opens a werk with one unit and rolls the die for {locomotiveName(
                            rollsFor
                        )}, so it cannot be undone.
                    </p>
                {/if}
                <div class="row">
                    {#if chosen}
                        <ConfirmButton
                            label="Develop · ${locomotiveData(chosen).developmentCost}"
                            onclick={() => gameSession.develop(chosen)}
                        />
                    {/if}
                    <button
                        type="button"
                        class="secondary"
                        disabled={gameSession.busy}
                        onclick={() => gameSession.passDevelopment()}>Develop nothing</button
                    >
                </div>
            {:else if machineState === MachineState.ExpandingCapacity}
                <p class="prompt">
                    Buy or upgrade units in your werks, then press Done. You have ${gameSession.myCash}{#if gameSession.plannedSpend > 0}:
                        ${gameSession.plannedSpend} planned, ${gameSession.plannedCash} left{/if}.
                </p>
                <CapacityPlanner />
                <label class="auto-ship">
                    <input
                        type="checkbox"
                        checked={gameSession.autoShip}
                        disabled={gameSession.busy}
                        onchange={(event) => gameSession.setAutoShip(event.currentTarget.checked)}
                    />
                    Sell everything automatically this round
                </label>
                <div class="row">
                    <ConfirmButton
                        label={doneLabel}
                        onclick={() => gameSession.finishExpanding()}
                    />
                </div>
            {:else if machineState === MachineState.Shipping}
                <p class="prompt">
                    Sell your locomotives{#if firstSale}&nbsp;(your first selling turn){/if}. Hold
                    back any you would rather sell in a later selling round.
                </p>
                <SaleList />
                <label class="auto-ship">
                    <input
                        type="checkbox"
                        checked={gameSession.saleAutoShip}
                        disabled={gameSession.busy}
                        onchange={(event) =>
                            gameSession.setSaleAutoShip(event.currentTarget.checked)}
                    />
                    Sell everything automatically for the rest of this Production
                </label>
                <div class="row">
                    {#if gameSession.plannedShipments.length > 0}
                        <ConfirmButton
                            label="Sell · +${plannedIncome}"
                            onclick={() => gameSession.ship(gameSession.plannedShipments)}
                        />
                    {/if}
                    <button
                        type="button"
                        class="secondary"
                        disabled={gameSession.busy}
                        onclick={() => gameSession.ship([])}>Hold everything</button
                    >
                </div>
            {/if}
        </div>
    {/if}
</div>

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

    .prompt {
        margin: 0;
        font-size: 15px;
        text-align: center;
    }

    .note {
        margin: 0;
        font-size: 13px;
        color: #46596b;
        text-align: center;
    }

    .auto-ship {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 14px;
        cursor: pointer;
    }

    .auto-ship input {
        width: 16px;
        height: 16px;
        accent-color: #25303a;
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

    .row {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 6px;
    }
</style>
