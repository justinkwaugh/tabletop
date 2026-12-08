<script lang="ts">
    import { createRouteWorker } from './routeWorker.js'
    import type { GameSession } from '@tabletop/frontend-components'
    import {
        ConnectionPremium,
        ForeignInvestors1880,
        MajorHomes1880,
        investorChooser,
        ownerShareOfTreasury,
        type HydratedState1880,
        type State1880
    } from '@tabletop/1880'
    import {
        CompanyPar,
        GameTable,
        InvestorChoice,
        InvestorMerger,
        OperatingOrderList,
        TrainPrivateExchange,
        OperatingActions,
        PlayerLoanRepayment,
        SelectionAuctionBidding,
        SelectionAuctionLots,
        type TitleActionDescription
    } from '@tabletop/18xx-ui'
    import { describe1880Action } from './history.js'
    import InvestorsInGame from './InvestorsInGame.svelte'
    import SetupHistoryEntry from './SetupHistoryEntry.svelte'
    import PrivatePowers from './PrivatePowers.svelte'
    import { operatingOrderList1880 } from './operatingOrder.js'
    import { requireSession1880 } from './session.svelte.js'
    let { gameSession }: { gameSession: GameSession<State1880, HydratedState1880> } = $props()
    const session = $derived(requireSession1880(gameSession))
    const privateOperationDescription = () => undefined
    const historyDescription: TitleActionDescription = (action, names, shared) =>
        describe1880Action(action, names, session.presentation.money, shared)
    const money = $derived(session.presentation.money)
    const stations = $derived(session.mapView.stations)
    const companyName = (companyId: string) => session.actionCompanyName(companyId)
    const chooser = $derived(investorChooser(session.gameState))
</script>

{#snippet historySetup()}<SetupHistoryEntry {session} />{/snippet}

{#snippet operatingOrder(reveal: (locationId: string) => void)}<OperatingOrderList
        view={operatingOrderList1880(session.gameState)}
        state={session.gameState}
        homes={MajorHomes1880}
        {money}
        companyName={(companyId) => session.companyName(companyId)}
        {stations}
        {reveal}
    />{/snippet}

<GameTable
    {session}
    {privateOperationDescription}
    {createRouteWorker}
    {historyDescription}
    boardPanel={{ label: 'Operating order', content: operatingOrder }}
    historySetup={session.gameState.removedInvestorIds ? historySetup : undefined}
>
    {#snippet actions(_focusLocation, focusRoute)}
        {#if session.gameState.removedInvestorIds && session.gameState.machineState === 'SelectionAuction'}
            <InvestorsInGame {session} />
        {/if}
        {#if session.gameState.pendingPar}
            <CompanyPar {session} />
        {:else if session.selectionAuction.active}
            {#if session.selectionAuction.model?.auction.bidding}
                <SelectionAuctionBidding {session} />
            {:else}
                <SelectionAuctionLots {session} />
            {/if}
        {:else if session.gameState.machineState === 'ChoosingInvestors'}
            <InvestorChoice
                investors={ForeignInvestors1880}
                choices={session.investors.choices}
                chooserName={chooser ? session.getPlayerName(chooser) : undefined}
                {stations}
                busy={session.busy}
                onChoose={(investorId) => session.investors.choose(investorId)}
            />
        {:else if session.investors.merger || session.investors.stationChoice}
            <InvestorMerger
                merger={session.investors.merger}
                stationChoice={session.investors.stationChoice}
                mergerReplaces={session.investors.mergerReplaces}
                treasury={session.investors.treasury}
                premium={ConnectionPremium}
                ownerShare={ownerShareOfTreasury(session.investors.treasury)}
                {money}
                {companyName}
                {stations}
                busy={session.busy}
                onMerge={(treasuryTo, replace) => session.investors.merge(treasuryTo, replace)}
                onReplace={(replace) => session.investors.replaceStation(replace)}
            />
        {:else if session.rocket.forced}
            <TrainPrivateExchange
                privateName="the Rocket of China"
                trainName="4"
                explanation={`The first 4-train closes the Rocket of China: choose the company that takes the second 4-train${session.rocket.forced.makesRoom ? ', and the train it gives up to make room' : ''}.`}
                companyIds={session.rocket.forced.companyIds}
                makesRoom={session.rocket.forced.makesRoom}
                discards={(companyId) => session.rocket.discards(companyId)}
                {companyName}
                {stations}
                trainColors={session.presentation.trainColors}
                busy={session.busy}
                onExchange={(companyId, trainId) => session.rocket.exchange(companyId, trainId)}
            />
        {:else}
            {#if session.investors.debtRepayment}
                <PlayerLoanRepayment
                    money={session.presentation.money}
                    owed={session.investors.debtRepayment.owed}
                    most={session.investors.debtRepayment.most}
                    noun="debt"
                    restriction="may buy no shares until it is repaid."
                    onRepay={(amount) => session.investors.repayDebt(amount)}
                />
            {/if}
            <PrivatePowers {session} />
            <OperatingActions {privateOperationDescription} onFocusRoute={focusRoute} {session} />
        {/if}
    {/snippet}
</GameTable>
