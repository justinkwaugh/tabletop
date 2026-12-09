<script lang="ts">
    import { createRouteWorker } from './routeWorker.js'
    import type { GameSession } from '@tabletop/frontend-components'
    import type { HydratedState1839, State1839 } from '@tabletop/1839'
    import {
        CompanyPar,
        DescendingSaleLots,
        GameTable,
        OperatingActions,
        PoolRedemption,
        SoldShareDecision,
        type TitleActionDescription
    } from '@tabletop/18xx-ui'
    import Concession from './Concession.svelte'
    import KabinetRequest from './KabinetRequest.svelte'
    import StationChanges from './StationChanges.svelte'
    import TitleDecision from './TitleDecision.svelte'
    import TrainGift from './TrainGift.svelte'
    import TreasurySales from './TreasurySales.svelte'
    import { describe1839Action } from './history.js'
    import { requireSession1839 } from './session.svelte.js'
    let { gameSession }: { gameSession: GameSession<State1839, HydratedState1839> } = $props()
    const session = $derived(requireSession1839(gameSession))

    const privateOperationDescription = () => undefined
    const historyDescription: TitleActionDescription = (action, { companyName, place }, shared) =>
        describe1839Action(
            action,
            {
                companyName,
                place,
                playerName: (id) => session.getPlayerName(id),
                bankName: 'Bank'
            },
            session.presentation.money,
            shared
        )
</script>

<!-- Choices open at any time, under whatever the turn shows (§9, §14.2.3.2.1). -->
{#snippet standing()}
    {#if session.confirmingConcession}
        <Concession {session} />
    {:else if session.choosingKabinetRequest}
        <KabinetRequest {session} />
    {:else if session.givingTrainOutOfTurn}
        <TrainGift {session} />
    {:else if session.canConcede || session.canRequestKabinet || session.givesTrainOutOfTurn}
        <!-- Not a section: the action panel clears its sections' spacing. -->
        <div class="standing" role="group" aria-label="Choices at any time">
            {#if session.givesTrainOutOfTurn}
                <TrainGift {session} />
            {/if}
            <KabinetRequest {session} />
            <Concession {session} />
        </div>
    {/if}
{/snippet}

<GameTable
    {session}
    {privateOperationDescription}
    {createRouteWorker}
    {historyDescription}
    additionalStockActions={session.stockPanels.menuOptions}
>
    <!-- A player may leave the game, give Diepenbrock's train or ask to use the Kabinet-Rochussen,
        off turn too. -->
    {#snippet offTurnPanel()}
        {@render standing()}
    {/snippet}
    {#snippet actions(_focusLocation, focusRoute)}
        <!-- A player confirming they leave the game, or choosing a request, sees that first. -->
        {#if session.confirmingConcession || session.choosingKabinetRequest || session.givingTrainOutOfTurn}
            {@render standing()}
        {:else if session.gameState.pendingPar}
            <CompanyPar {session} />
        {:else if session.descendingSale.active}
            <DescendingSaleLots {session} />
        {:else if session.soldShares.prompt}
            <SoldShareDecision {session} actions={session.soldShares} />
        {:else if session.titleDecision}
            <!-- Deciding on nationalization, the owner may give Diepenbrock's train first. -->
            {#if !session.givesTrainOutOfTurn}
                <TrainGift {session} />
            {/if}
            {#if !session.givingTrain}
                <TitleDecision {session} />
            {/if}
        {:else if session.stockPanels.open === 'redeem'}
            <PoolRedemption {session} actions={session.soldShares} />
        {:else}
            {#if !session.givesTrainOutOfTurn}
                <TrainGift {session} />
            {/if}
            <StationChanges {session} />
            <!-- Paused for the Kabinet-Rochussen's owner, the director's own steps wait. -->
            {#if !session.stationChangeKind && !session.canPassKabinet}
                <TreasurySales {session} />
                <OperatingActions
                    {privateOperationDescription}
                    onFocusRoute={focusRoute}
                    {session}
                />
            {/if}
        {/if}
        {#if !session.confirmingConcession && !session.choosingKabinetRequest && !session.givingTrainOutOfTurn}
            {@render standing()}
        {/if}
    {/snippet}
</GameTable>

<style>
    /* Apart from the turn's own choices, which they should never be mistaken for. */
    .standing {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding-top: 22px;
    }
</style>
