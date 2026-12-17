<script lang="ts">
    import { assertExists, type GameAction } from '@tabletop/common'
    import { historyGroups, operatingPlayerOf } from './historyGroups.js'
    import HistoryGroup from './HistoryGroup.svelte'
    import OperatingOrderHistory from './OperatingOrderHistory.svelte'
    import RoundHistory from './RoundHistory.svelte'
    import AuctionHistoryCard from './AuctionHistoryCard.svelte'
    import type { TableHistory } from './tableHistory.svelte.js'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import type { Snippet } from 'svelte'
    let {
        session,
        history,
        onPreviewMap,
        trainColors,
        newestFirst,
        setup
    }: {
        newestFirst: boolean
        onPreviewMap: (action: GameAction) => void
        session: EighteenXXSessionView
        history: TableHistory
        trainColors: Readonly<Record<string, string>>
        setup?: Snippet
    } = $props()
    const money = $derived(session.presentation.money)
    const jumpDisabled = $derived(
        session.busy || session.updatingVisibleState || session.history.isDisabled()
    )
    function jumpToHistory(index: number) {
        if (!jumpDisabled) void session.history.goToActionIndex(index, { exact: true })
    }
    const rounds = $derived(history.groupedRounds)
    const currentHeaderId = $derived(session.isViewingHistory ? rounds[0]?.id : undefined)
    function returnToCurrent() {
        if (!jumpDisabled) void session.history.goToEnd()
    }
    const companyName = (id: string) => session.historyCompanyName(id)
    const describe = (action: GameAction) => history.describe(action)

    function lot(lotId: string) {
        const lot = session.offers.model?.lots.find((lot) => lot.id === lotId)
        assertExists(lot, 'Auction history requires a known offered lot')
        return lot
    }
</script>

<RoundHistory
    {currentHeaderId}
    onReturn={returnToCurrent}
    onJump={jumpToHistory}
    {jumpDisabled}
    {rounds}
    phaseColors={session.presentation.phaseColors}
    phaseLabel={(ids) => session.phaseLabel(ids)}
    {newestFirst}
    {setup}
    historyComplete={session.hasCompleteHistory}
>
    {#snippet orderContent(order)}
        <OperatingOrderHistory {order} stations={session.mapView.stations} {companyName} />
    {/snippet}
    {#snippet children(round)}
        {@const groups = historyGroups(
            round.entries,
            round.label.startsWith('OR '),
            (action) => !!describe(action).consequence
        )}
        <ol aria-label={`${round.label} actions`}>
            {#each newestFirst ? groups : groups.toReversed() as entry (entry.id)}
                {#if entry.kind === 'auction'}
                    {@const offered = lot(entry.offer.lotId)}
                    <li class="auction">
                        <AuctionHistoryCard
                            {money}
                            card={entry}
                            lot={offered}
                            lotName={session.lotName(offered)}
                            privateParts={session.privateSwatchParts}
                            playerName={(id) => session.getPlayerName(id)}
                            playerColor={(id) => session.playerColorValue(id)}
                            {describe}
                        />
                    </li>
                {:else}
                    <li>
                        <HistoryGroup
                            {money}
                            {newestFirst}
                            group={entry}
                            onReturn={round.id === currentHeaderId &&
                            entry.id === groups.find((group) => group.kind === 'operation')?.id
                                ? returnToCurrent
                                : undefined}
                            onJump={jumpToHistory}
                            {jumpDisabled}
                            {onPreviewMap}
                            previewsMap={(action) => session.previewsHistoryMap(action)}
                            previewActionId={session.historicalMap?.actionId}
                            appearance={entry.companyId
                                ? session.mapView.stations[entry.companyId]
                                : undefined}
                            playerName={(id) => session.getPlayerName(id)}
                            playerColor={(id) => session.playerColorValue(id)}
                            operatingPlayerId={entry.kind === 'operation'
                                ? operatingPlayerOf(entry, session.actions, (id) =>
                                      history.currentController(id)
                                  )
                                : entry.playerId}
                            phasePalette={session.phaseChangePalette}
                            {trainColors}
                            shareCards={(action) => session.shareCards(action)}
                            trainName={(id) => session.trainDepot.trainDefinition(id).name}
                            trainsPerCertificate={(id) =>
                                session.trainDepot.trainDefinition(id).trainsPerCertificate ?? 1}
                            orderChanges={history.entryOrders}
                            cash={history.cash}
                            bankBreaks={history.bankBreaks}
                            stations={session.mapView.stations}
                            {describe}
                            companyName={(id) => session.companyName(id)}
                            companyLabels={history.labels}
                            privateParts={session.privateSwatchParts}
                        />
                    </li>
                {/if}
            {/each}
        </ol>
    {/snippet}
</RoundHistory>

<style>
    ol {
        list-style: none;
        padding: 0;
        margin: 0;
    }
    li {
        margin: 0;
        padding: 0;
    }
</style>
