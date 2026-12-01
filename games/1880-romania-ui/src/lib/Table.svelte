<script lang="ts">
    import { createRouteWorker } from './routeWorker.js'
    import type { GameSession } from '@tabletop/frontend-components'
    import {
        InvestorsRomania,
        MajorHomesRomania,
        type HydratedStateRomania,
        type StateRomania
    } from '@tabletop/1880-romania'
    import { ConnectionPremium, ownerShareOfTreasury } from '@tabletop/18xx'
    import {
        CompanyPar,
        GameTable,
        InvestorChoice,
        InvestorMerger,
        OperatingActions,
        OperatingOrderList,
        PlayerLoanRepayment,
        SelectionAuctionBidding,
        SelectionAuctionLots,
        TrainPrivateExchange,
        type TitleActionDescription
    } from '@tabletop/18xx-ui'
    import AmiraBoard from './AmiraBoard.svelte'
    import AmiraTurnNote from './AmiraTurnNote.svelte'
    import SetupHistoryEntry from './SetupHistoryEntry.svelte'
    import { describeRomaniaAction } from './history.js'
    import { operatingOrderListRomania } from './operatingOrder.js'
    import { requireSessionRomania } from './session.svelte.js'
    let { gameSession }: { gameSession: GameSession<StateRomania, HydratedStateRomania> } = $props()
    const session = $derived(requireSessionRomania(gameSession))
    const privateOperationDescription = () => undefined
    const historyDescription: TitleActionDescription = (action, names, shared) =>
        describeRomaniaAction(action, names, session.presentation.money, shared)
    const money = $derived(session.presentation.money)
    const stations = $derived(session.mapView.stations)
    const companyName = (companyId: string) => session.actionCompanyName(companyId)
    const chooser = $derived(InvestorsRomania.investorChooser(session.gameState))
</script>

{#snippet historySetup()}<SetupHistoryEntry {session} />{/snippet}

{#snippet amiraBoard()}<AmiraBoard
        state={session.gameState}
        {stations}
        companyName={(companyId) => session.companyName(companyId)}
        playerName={(playerId) => session.getPlayerName(playerId)}
    />{/snippet}

{#snippet operatingOrder(reveal: (locationId: string) => void)}<OperatingOrderList
        view={operatingOrderListRomania(session.gameState)}
        state={session.gameState}
        homes={MajorHomesRomania}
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
    historySetup={session.gameState.variant ? historySetup : undefined}
    playerCardsExtra={session.gameState.amira ? amiraBoard : undefined}
>
    {#snippet actions(_focusLocation, focusRoute)}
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
                investors={session.investorHomes}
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
        {:else if session.electroputere.forced}
            <TrainPrivateExchange
                privateName="Electroputere"
                trainName="3+3"
                explanation="The first 3+3-train closes Electroputere: choose the company that takes another 3+3-train. A company then over its train limit gives up the trains its director chooses."
                companyIds={session.electroputere.forced.companyIds}
                makesRoom={session.electroputere.forced.makesRoom}
                discards={(companyId) => session.electroputere.discards(companyId)}
                {companyName}
                {stations}
                trainColors={session.presentation.trainColors}
                busy={session.busy}
                onExchange={(companyId, trainId) =>
                    session.electroputere.exchange(companyId, trainId)}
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
            {#if session.amiraStep}<AmiraTurnNote {...session.amiraStep} />{/if}
            <OperatingActions {privateOperationDescription} onFocusRoute={focusRoute} {session} />
        {/if}
    {/snippet}
</GameTable>
