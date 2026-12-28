<script lang="ts">
    import type { GameAction } from '@tabletop/common'
    import {
        actingOperatingCompany,
        isOfferAuctionLot,
        isBidOnAuctionLot,
        isPassAuction,
        isBuyTrain,
        isBuyPrivateTrain,
        isDistributeEarnings,
        isLayTile,
        isPrivateTileLay,
        isRespondToTrackConsent,
        trainsOwnedBy
    } from '@tabletop/18xx'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import {
        companyLabels,
        joinDetails,
        type HistoryDescription,
        type TitleActionDescription
    } from './historyDescription.js'
    import { isHistoryBookkeeping } from './historyNavigation.js'
    import {
        companyActedFor,
        creditedSentence,
        companyActionPlayer,
        lastActionCredit,
        lastActionPrice,
        lastNotableStep,
        payoutRecipients
    } from './lastAction.js'
    import { describeLastAction } from './lastActionDescription.js'
    import TrainBadgeList from '../trains/TrainBadgeList.svelte'
    import TrackLayResult from './TrackLayResult.svelte'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import GameEnding from '../ending/GameEnding.svelte'
    import ShareCardStrip from './ShareCardStrip.svelte'
    import TurnHeading from './TurnHeading.svelte'
    import { historyPhaseChange } from './historyPhaseChange.js'
    import { contrastingTextColor } from '../colors/contrastingTextColor.js'
    import TrainCardStrip from '../trains/TrainCardStrip.svelte'
    import { shareSign } from './shareCards.js'
    import RecordText from './RecordText.svelte'
    import HistoryCallout from './HistoryCallout.svelte'
    import RustedTrains from '../phases/RustedTrains.svelte'
    import { bankBreakCallout, descriptionCallouts } from './historyCallouts.js'
    import { historyBankBreaks, historyStates } from './historyStates.js'

    let {
        session,
        trainColors,
        describeAction
    }: {
        session: EighteenXXSessionView
        trainColors: Readonly<Record<string, string>>
        describeAction?: TitleActionDescription
    } = $props()
    const money = $derived(session.presentation.money)
    const gameState = $derived(session.gameState)
    const actions = $derived(session.actions)
    // Stored form: callouts replay the step from a copy, which the hydrated state's functions prevent.
    const recordedState = $derived(session.gameState.dehydrate())
    const company = $derived(
        gameState.companies.find((company) => company.id === actingOperatingCompany(gameState))
    )
    const statusLabels: Readonly<Record<string, string>> = {
        OfferingLot: 'Auction offerings',
        OfferBidding: 'Auction bidding',
        WaterfallAuction: 'Private auction',
        AuctionBidding: 'Auction bidding',
        SelectionAuction: 'Private auction',
        DescendingSale: 'Private sale',
        LayingTrack: 'Track construction',
        PlacingStation: 'Station placement',
        RunningTrains: 'Train operations',
        DistributingEarnings: 'Revenue distribution',
        BuyingTrains: 'Train purchases',
        FundingTrain: 'Emergency train funding',
        DiscardingTrains: 'Excess trains',
        AdvancingPhase: 'Phase change',
        Bankrupt: 'Bankruptcy'
    }
    const status = $derived(
        gameState.trackConsent
            ? 'Track permission pending'
            : gameState.purchaseOffer
              ? 'Purchase offer pending'
              : gameState.privateTrackLay
                ? 'Private tile placement'
                : [
                        'StockRound',
                        'OperatingSet',
                        'LayingTrack',
                        'PlacingStation',
                        'RunningTrains',
                        'DistributingEarnings',
                        'BuyingTrains'
                    ].includes(gameState.machineState)
                  ? undefined
                  : gameState.trainFunding &&
                      trainsOwnedBy(gameState, {
                          kind: 'company',
                          companyId: gameState.trainFunding.purchase.companyId
                      }).length
                    ? // A president's optional help is an ordinary purchase, not an emergency.
                      statusLabels.BuyingTrains
                    : statusLabels[gameState.machineState]
    )
    function describe(action: GameAction): HistoryDescription {
        return describeLastAction(session, action, describeAction)
    }
    const labels = $derived(
        companyLabels(
            gameState.companies,
            (id) => session.companyInitials(id),
            (id) => session.companyName(id)
        )
    )
    const step = $derived(lastNotableStep(actions, (action) => !!describe(action).routine))
    function trainCardsFor(action: GameAction, description: HistoryDescription) {
        return (description.trainDefinitionIds ?? []).flatMap((id) => {
            const imageUrl = session.publishedTrainImage(id)
            if (!imageUrl) return []
            const definition = session.trainDepot.trainDefinition(id)
            const paid =
                isBuyTrain(action) || isBuyPrivateTrain(action) ? action.expectedPrice : undefined
            return [
                {
                    id,
                    name: definition.name,
                    imageUrl,
                    price: paid !== undefined && paid !== definition.price ? paid : undefined
                }
            ]
        })
    }
    function auctionLotPassedOn(action: GameAction) {
        if (!isPassAuction(action)) return undefined
        // A pass belongs to the bidding opened by the most recent offer or bid before it.
        const lotAction = actions
            .slice(0, actions.indexOf(action))
            .findLast((item) => !isPassAuction(item) && !isHistoryBookkeeping(item))
        return lotAction && (isOfferAuctionLot(lotAction) || isBidOnAuctionLot(lotAction))
            ? session.auctionLotsFor(gameState).find((lot) => lot.id === lotAction.lotId)
            : undefined
    }
    /** The table-wide events the step caused: limit changes and the title's own, then the bank breaking. */
    function stepCallouts(
        action: GameAction,
        description: HistoryDescription,
        consequences: readonly GameAction[]
    ) {
        // Only the step's own actions are undone to find where the bank broke, from the plain
        // displayed state; an action without its reversal data has no state before it to compare.
        const states = historyStates(
            actions.slice(actions.indexOf(action)),
            recordedState,
            session.endingRules
        )
        const bankBreak = [...historyBankBreaks(states)].find(([id]) => states.get(id)?.before)?.[1]
        return [
            ...[description, ...consequences.map(describe)].flatMap(descriptionCallouts),
            ...(bankBreak ? [bankBreakCallout(bankBreak)] : [])
        ]
    }
    const latest = $derived.by(() => {
        const [action, ...consequences] = step
        if (!action) return
        const description = describe(action)
        const credit = lastActionCredit(actions, action, description)
        const trainCards = trainCardsFor(action, description)
        const lot = auctionLotPassedOn(action)
        const text = lot
            ? `Passed on ${session.lotName(lot)}`
            : trainCards.length
              ? `${description.text} ${trainCards.map((card) => card.name).join(', ')}`
              : (description.afterActorText ?? description.text)
        const companyCredit = credit?.kind === 'company' ? credit : undefined
        const actor = companyCredit
            ? session.historyCompanyName(companyCredit.companyId)
            : credit?.kind === 'player'
              ? session.getPlayerName(credit.playerId)
              : undefined
        const creditedCompanyId = companyCredit?.companyId
        const companyPlayerId = companyCredit && companyActionPlayer(companyCredit, gameState)
        return {
            credit,
            companyPlayer: companyPlayerId
                ? {
                      name: session.getPlayerName(companyPlayerId),
                      color: session.playerColorValue(companyPlayerId)
                  }
                : undefined,
            sentence: creditedSentence(text, actor, labels),
            price: lastActionPrice(action, description),
            payments: isDistributeEarnings(action)
                ? payoutRecipients(action, (owner) => session.ownerName(owner), money)
                : undefined,
            detail: joinDetails(
                historyPhaseChange(action, session.phaseChangePalette)?.label,
                description.detail
            ),
            rustedTrains: description.rustedTrains ?? [],
            detailLines: description.detailLines ?? [],
            trainDefinitionIds: trainCards.length ? [] : (description.trainDefinitionIds ?? []),
            trainAttachments: trainCards.length ? [] : (description.trainAttachments ?? []),
            track:
                isLayTile(action) || isPrivateTileLay(action)
                    ? action.metadata
                    : isRespondToTrackConsent(action) && action.metadata?.accepted
                      ? action.metadata.request.details
                      : undefined,
            shareCards: session.shareCards(action),
            shareSign: shareSign(action),
            trainCards,
            callouts: stepCallouts(action, description, consequences),
            consequences: consequences.map((consequence) => {
                const consequenceDescription = describe(consequence)
                const phase = historyPhaseChange(consequence, session.phaseChangePalette)
                const companyId = companyActedFor(consequence)
                return {
                    id: consequence.id,
                    description: consequenceDescription,
                    phase,
                    detail: joinDetails(phase?.label, consequenceDescription.detail),
                    companyId: companyId === creditedCompanyId ? undefined : companyId
                }
            })
        }
    })
    const turnPlayerId = $derived(session.turnPlayerId(gameState))
    const decision = $derived(
        session.isViewingHistory || !gameState.activePlayerIds.length
            ? undefined
            : session.awaitedDecision(gameState)
    )
    const interrupted = $derived(
        !session.isViewingHistory &&
            gameState.activePlayerIds.length > 0 &&
            (!!decision || gameState.activePlayerIds.some((id) => id !== turnPlayerId))
    )
</script>

{#if gameState.result}
    <GameEnding {session} position={gameState} />
{:else}
    <section class="position centered-panel" aria-label="Position summary">
        {#if interrupted}
            <TurnHeading {session} playerIds={gameState.activePlayerIds} waiting />
        {:else if !session.isViewingHistory && turnPlayerId}
            <TurnHeading {session} playerIds={[turnPlayerId]} />
        {/if}
        {#if decision}
            <header class="section-heading"><strong>{decision.title}</strong></header>
            <div class="entry decision" aria-label="Awaited decision">
                <div class="lines">
                    <span class="mark"
                        >{#if decision.companyId && session.mapView.stations[decision.companyId]}<CompanyToken
                                appearance={session.mapView.stations[decision.companyId]}
                                size={18}
                            />{/if}</span
                    >
                    <p class="headline">
                        <RecordText
                            text={decision.text}
                            privateParts={session.privateSwatchParts}
                        />
                    </p>
                </div>
            </div>
        {/if}
        {#if !session.isViewingHistory && latest}
            <header class="section-heading">
                <strong>Last action</strong>{#if latest.companyPlayer}<span class="company-player"
                        ><span
                            class="player-dot"
                            style:background={latest.companyPlayer.color}
                            aria-hidden="true"
                        ></span><strong>{latest.companyPlayer.name}</strong></span
                    >{/if}
            </header>
        {:else if session.isViewingHistory && status}<header>
                <strong>{status}</strong>
            </header>{/if}
        {#if latest}
            <div class="entry" aria-label="Recorded action">
                <div class="lines">
                    <span class="mark"
                        >{#if latest.credit?.kind === 'company' && session.mapView.stations[latest.credit.companyId]}<CompanyToken
                                appearance={session.mapView.stations[latest.credit.companyId]}
                                size={18}
                            />{:else if latest.credit?.kind === 'player'}<span
                                class="player-dot"
                                style:background={session.playerColorValue(latest.credit.playerId)}
                            ></span>{/if}</span
                    >
                    <p class="headline">
                        {#if latest.sentence.actor}<strong>{latest.sentence.actor}</strong
                            >{' '}{/if}<RecordText
                            text={latest.sentence.text}
                            privateParts={session.privateSwatchParts}
                        />{#if latest.trainDefinitionIds.length}{' '}<span class="trains"
                                ><TrainBadgeList
                                    definitionIds={latest.trainDefinitionIds}
                                    attachments={latest.trainAttachments}
                                    name={(id) => session.trainDepot.trainDefinition(id).name}
                                    perCertificate={(id) =>
                                        session.trainDepot.trainDefinition(id)
                                            .trainsPerCertificate ?? 1}
                                    colors={trainColors}
                                /></span
                            >{/if}{#if latest.price}{latest.price.connective === '·'
                                ? ' · '
                                : ' '}<span class="price"
                                >{latest.price.connective === 'for' ? 'for ' : ''}<strong
                                    >{latest.price.amount}</strong
                                ></span
                            >{/if}
                    </p>
                    {#if latest.payments}<p class="detail">{latest.payments}</p>{/if}
                    {#if latest.rustedTrains.length}<p class="detail">
                            <RustedTrains
                                kinds={latest.rustedTrains}
                                stations={session.mapView.stations}
                                trainName={(id) => session.trainDepot.trainDefinition(id).name}
                                {trainColors}
                            />
                        </p>{/if}
                    {#if latest.detail}<p class="detail">
                            <RecordText
                                text={latest.detail}
                                privateParts={session.privateSwatchParts}
                            />
                        </p>{/if}
                    {#each latest.detailLines as line, index (index)}<p class="detail">
                            <RecordText text={line} privateParts={session.privateSwatchParts} />
                        </p>{/each}
                    {#each latest.consequences as consequence (consequence.id)}
                        {@const appearance = consequence.companyId
                            ? session.mapView.stations[consequence.companyId]
                            : undefined}
                        <span class="mark"
                            >{#if appearance}<CompanyToken {appearance} size={16} />{/if}</span
                        >
                        <p
                            class="consequence"
                            class:phase-change={!!consequence.phase}
                            style:--phase-color={consequence.phase?.color}
                            style:--phase-ink={consequence.phase
                                ? contrastingTextColor(consequence.phase.color)
                                : undefined}
                        >
                            <strong
                                ><RecordText
                                    text={consequence.description.text}
                                    privateParts={session.privateSwatchParts}
                                /></strong
                            >{#if consequence.description.trainDefinitionIds?.length}{' '}<span
                                    class="trains"
                                    ><TrainBadgeList
                                        definitionIds={consequence.description.trainDefinitionIds}
                                        attachments={consequence.description.trainAttachments}
                                        name={(id) => session.trainDepot.trainDefinition(id).name}
                                        perCertificate={(id) =>
                                            session.trainDepot.trainDefinition(id)
                                                .trainsPerCertificate ?? 1}
                                        colors={trainColors}
                                    /></span
                                >{/if}{#if consequence.description.value}{` ${consequence.description.value}`}{/if}{#if consequence.description.rustedTrains?.length}{' · '}<RustedTrains
                                    kinds={consequence.description.rustedTrains}
                                    stations={session.mapView.stations}
                                    trainName={(id) => session.trainDepot.trainDefinition(id).name}
                                    {trainColors}
                                />{/if}{#if consequence.detail}{' · '}<RecordText
                                    text={consequence.detail}
                                    privateParts={session.privateSwatchParts}
                                />{/if}{#each consequence.description.detailLines ?? [] as line, index (index)}<br
                                /><RecordText
                                    text={line}
                                    privateParts={session.privateSwatchParts}
                                />{/each}
                        </p>
                    {/each}
                </div>
                {#if latest.track || latest.shareCards.length || latest.trainCards.length}
                    <div class="thumb">
                        {#if latest.track}
                            <TrackLayResult
                                details={latest.track}
                                map={session.mapView.map}
                                tileSet={session.mapView.tileSet}
                                layouts={session.mapView.layouts}
                                appearance={session.tileAppearance}
                                size={40}
                            />
                        {/if}
                        {#if latest.shareCards.length}
                            <ShareCardStrip
                                cards={latest.shareCards}
                                stacked
                                sign={latest.shareSign}
                            />
                        {/if}
                        {#if latest.trainCards.length}
                            <TrainCardStrip cards={latest.trainCards} {money} />
                        {/if}
                    </div>
                {/if}
            </div>
            {#each latest.callouts as callout, index (index)}<HistoryCallout {callout} />{/each}
        {/if}
    </section>
{/if}

<style>
    .position {
        padding: 6px 0;
        color: var(--rail-text, #514536);
        font-size: 13px;
    }
    header {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 8px;
    }
    .section-heading {
        margin-bottom: 4px;
    }
    .entry.decision {
        margin-bottom: 20px;
    }
    header strong {
        font-size: 11px;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        font-weight: 500;
    }
    .entry {
        display: flex;
        align-items: center;
        gap: 12px;
        width: fit-content;
        max-width: min(360px, 100%);
        margin: 0 auto;
        font-variant-numeric: tabular-nums;
    }
    .lines {
        display: grid;
        grid-template-columns: 18px auto;
        column-gap: 6px;
        row-gap: 1px;
        min-width: 0;
    }
    .lines > p:not(.headline):not(.consequence) {
        grid-column: 2;
    }
    .mark {
        display: flex;
        justify-content: center;
        align-items: center;
        height: 18px;
    }
    .mark :global(svg) {
        display: block;
    }
    .thumb {
        flex-shrink: 0;
        --share-card-height: 64px;
        --train-card-width: 72px;
    }
    .thumb :global(.share-cards) {
        position: relative;
    }
    p {
        margin: 0;
    }
    .headline {
        line-height: 18px;
    }
    .headline strong {
        font-weight: 600;
    }
    .price {
        white-space: nowrap;
    }
    .player-dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
    }
    .company-player {
        display: inline-flex;
        align-items: center;
        gap: 5px;
    }
    .company-player .player-dot {
        width: 8px;
        height: 8px;
    }
    .trains {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        vertical-align: middle;
    }
    .detail,
    .consequence {
        font-size: 12px;
        line-height: 16px;
        color: var(--rail-muted, #786550);
    }
    .consequence {
        margin-top: 1px;
    }
    .consequence strong {
        font-weight: 600;
        color: var(--rail-text, #514536);
    }
    .phase-change {
        --rail-text: light-dark(#302c27, var(--phase-ink));
        --rail-muted: light-dark(#817565, var(--phase-ink));
        padding: 1px 6px;
        border-left: 3px solid var(--phase-color);
        border-radius: 2px;
        background: color-mix(
            in srgb,
            var(--phase-color) var(--rail-phase-tint, 32%),
            var(--rail-surface, #f7f5f0)
        );
    }
</style>
