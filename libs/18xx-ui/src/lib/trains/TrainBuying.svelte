<script lang="ts">
    import { trainCertificateName, type TrainPurchaseDetails } from '@tabletop/18xx'
    import CompanyTreasuryLine from '../finance/CompanyTreasuryLine.svelte'
    import type { TrainSource } from '../session/trainBuyingSelection.js'
    import TrainPurchaseButton from './TrainPurchaseButton.svelte'
    import TrainBadge from './TrainBadge.svelte'
    import CompanyTrainBuying from './CompanyTrainBuying.svelte'
    import StationPurchases from '../finance/StationPurchases.svelte'
    import TrainFunding from './TrainFunding.svelte'
    import PhaseChanges from '../phases/PhaseChanges.svelte'
    import SlidingToggle from '../table/SlidingToggle.svelte'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import type { Snippet } from 'svelte'
    import { counted } from '../presentation/count.js'
    let {
        session,
        trainColors,
        showUndo = true,
        purchasedTrain
    }: {
        trainColors: Readonly<Record<string, string>>
        showUndo?: boolean
        session: EighteenXXSessionView
        /** What a title adds beside a train bought this turn, by train id; each train then has a row. */
        purchasedTrain?: Snippet<[string]>
    } = $props()
    const money = $derived(session.presentation.money)
    const step = $derived(session.gameState.trainPurchaseStep)
    const currentDepot = $derived(session.trainBuying.currentDepotOffers)
    const marketChoices = $derived.by(() => {
        const groups = new Map<string, { details: TrainPurchaseDetails; count: number }>()
        const offers = [
            ...session.trainBuying.marketOffers.flatMap((offer) =>
                offer.details ? [offer.details] : []
            ),
            ...session.trainFunding.marketPurchases
        ]
        for (const details of offers) {
            const key = `${details.definitionId}:${details.price}`
            const group = groups.get(key)
            if (group) group.count += 1
            else groups.set(key, { details, count: 1 })
        }
        return [...groups.values()]
    })
    const SourceLabels: Readonly<Record<TrainSource, string>> = $derived({
        depot: session.terms.depot,
        mine: 'My companies',
        others: 'Other companies'
    })
</script>

{#snippet trainChoice(
    definitionId: string,
    price: number,
    remaining: number | 'unlimited',
    details: TrainPurchaseDetails | undefined,
    market = false,
    funding = false,
    reason: string | undefined = undefined
)}
    {@const definition = session.trainDepot.trainDefinition(definitionId)}
    <div class="depot-entry" class:unavailable={!!reason}>
        <TrainPurchaseButton
            {money}
            name={trainCertificateName(definition)}
            {price}
            color={trainColors[definitionId]}
            imageUrl={session.publishedTrainImage(definitionId)}
            listPrice={definition.price}
            {definitionId}
            {market}
            disabled={!(funding ? session.trainFunding.canFund : session.trainBuying.canBuy) ||
                !details}
            onclick={() => {
                if (details)
                    void (funding
                        ? session.trainFunding.fund(details)
                        : session.trainBuying.buy(details))
            }}
        />
        <small class="remaining"
            >{market ? 'Market · ' : ''}{remaining === 'unlimited'
                ? 'Unlimited'
                : `${remaining} remaining`}</small
        >
        {#if reason}<small class="reason">{reason}</small>{/if}
        {#if !market && !funding && details}
            {@const borrowing = session.trainBuying.borrowing(details)}
            {#if borrowing?.fallsShort}<small class="help short"
                    >{borrowing.priceAfter === 0
                        ? `${counted(borrowing.loans, 'loan')} take the price to ${money(0)}: no train`
                        : 'The loans run out before the price: no train'}</small
                >{:else if borrowing?.loans}<small class="help"
                    >Borrows {counted(
                        borrowing.loans,
                        'loan'
                    )}{#if borrowing.priceAfter !== undefined}, price
                        {money(borrowing.priceAfter)}{/if}</small
                >{/if}
        {/if}
        {#if funding}
            {@const plan = details && session.trainFunding.planFor(details)}
            {#if plan?.treasuryProceeds}<small class="help"
                    >Treasury shares will raise {money(plan.treasuryProceeds)}</small
                >{/if}
            {#each plan?.contributions ?? [] as help, index (index)}
                <small class="help">{session.ownerName(help.owner)} adds {money(help.amount)}</small
                >
            {/each}
        {/if}
    </div>
{/snippet}

{#if session.gameState.phaseChange}<PhaseChanges {session} {showUndo} />{/if}
{#if session.gameState.trainFunding}<TrainFunding {session} {showUndo} {trainColors} />{/if}

{#if step && session.gameState.machineState === 'BuyingTrains'}
    <section aria-label="Train purchases">
        {#if session.gameState.purchaseOffer?.asset.kind === 'train'}
            <CompanyTrainBuying {session} {trainColors} />
        {:else}
            {#if !session.trainFunding.fundingOnly || session.trainFunding.optional}
                <header>
                    <h2>
                        Choose a train to buy
                        {#if !session.operating.finishReason}
                            or <button
                                class="action-button inline-action"
                                onclick={() => session.operating.finish()}
                                disabled={!session.operating.canFinish}>finish</button
                            >
                        {/if}
                    </h2>
                    {#if showUndo}<button
                            onclick={() => session.undo()}
                            disabled={session.busy ||
                                session.updatingVisibleState ||
                                session.isViewingHistory ||
                                (!session.trainBuying.depotSelection && !session.actions.length)}
                            >Undo</button
                        >{/if}
                </header>
            {/if}
            {#if step}<CompanyTreasuryLine
                    {session}
                    companyId={step.companyId}
                    borrowable={session.trainBuying.model.depotBorrowing()}
                />{/if}

            {#if session.trainBuying.sources.length > 1}
                {@const sources = session.trainBuying.sources}
                <nav aria-label="Train source" class="sources">
                    <span>Buy from</span>
                    <SlidingToggle
                        count={sources.length}
                        selectedIndex={sources.indexOf(session.trainBuying.source)}
                    >
                        {#each sources as source (source)}<button
                                aria-pressed={session.trainBuying.source === source}
                                onclick={() => session.trainBuying.selectSource(source)}
                                >{SourceLabels[source]}</button
                            >{/each}
                    </SlidingToggle>
                </nav>
            {/if}
            {#if session.trainBuying.source === 'depot'}
                {#if session.trainFunding.fundingOnly}
                    <TrainFunding {session} {trainColors} {showUndo} />
                {:else}
                    <div class="trains">
                        {#each currentDepot as offer (offer.definitionId)}
                            {@const fundingPurchase = session.trainFunding.depotPurchases.find(
                                (purchase) => purchase.definitionId === offer.definitionId
                            )}
                            {@render trainChoice(
                                offer.definitionId,
                                offer.evaluation.details?.price ??
                                    session.trainDepot.trainDefinition(offer.definitionId).price,
                                offer.remaining,
                                offer.evaluation.details ?? fundingPurchase,
                                false,
                                !!fundingPurchase,
                                fundingPurchase ? undefined : offer.evaluation.reason
                            )}
                        {/each}
                        {#each marketChoices as { details, count } (`${details.definitionId}:${details.price}`)}
                            {@render trainChoice(
                                details.definitionId,
                                details.price,
                                count,
                                details,
                                true,
                                session.trainFunding.marketPurchases.some(
                                    (purchase) => purchase.trainId === details.trainId
                                )
                            )}
                        {/each}
                    </div>
                    {#if session.trainBuying.exchangeChoices.length}<h3>Trade in</h3>
                        <div class="trains">
                            {#each session.trainBuying.exchangeChoices as { exchange, tradedDefinitionId } (`${exchange.definitionId}:${tradedDefinitionId}:${exchange.price}`)}
                                {@const definition = session.trainDepot.trainDefinition(
                                    exchange.definitionId
                                )}
                                <div class="depot-entry">
                                    <TrainPurchaseButton
                                        {money}
                                        name={trainCertificateName(definition)}
                                        price={exchange.price}
                                        color={trainColors[exchange.definitionId]}
                                        imageUrl={session.publishedTrainImage(
                                            exchange.definitionId
                                        )}
                                        listPrice={definition.price}
                                        definitionId={exchange.definitionId}
                                        disabled={!session.trainBuying.canBuy}
                                        onclick={() => session.trainBuying.buy(exchange)}
                                    />
                                    <small class="remaining traded"
                                        >trading in <TrainBadge
                                            name={session.certificateName(tradedDefinitionId)}
                                            color={trainColors[tradedDefinitionId]}
                                        /></small
                                    >
                                </div>
                            {/each}
                        </div>{/if}
                {/if}
            {:else}<CompanyTrainBuying {session} {trainColors} />{/if}
            {#if session.trainBuying.currentPurchases.length}
                <div
                    class="purchased"
                    class:rows={!!purchasedTrain}
                    aria-label="Trains purchased this OR"
                >
                    <span>Purchased</span>
                    {#each session.trainBuying.currentPurchases as purchase (purchase.trainId)}
                        <span class="purchased-train">
                            <span class="bought"
                                ><TrainBadge
                                    name={session.certificateName(purchase.definitionId)}
                                    color={trainColors[purchase.definitionId]}
                                    mark={session.presentation.trainBadgeMark?.(
                                        session.gameState,
                                        purchase.train
                                    )}
                                />{#if purchase.sellerCompanyId}<span
                                        >{' '}from {session.ownerName({
                                            kind: 'company',
                                            companyId: purchase.sellerCompanyId
                                        })}</span
                                    >{/if}</span
                            >{@render purchasedTrain?.(purchase.trainId)}
                        </span>
                    {/each}
                </div>
            {/if}
            <StationPurchases {session} />
        {/if}
    </section>
{/if}

<style>
    section {
        padding: 4px 0 0;
        color: var(--rail-text, #514536);
        font:
            13px/1.5 ui-sans-serif,
            system-ui,
            sans-serif;
    }
    header,
    .purchased {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
    }
    h2 {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        width: 100%;
        font-size: 13px;
        font-weight: 400;
        margin: 0;
    }
    h3 {
        font-size: 12px;
        font-weight: 500;
        text-align: center;
        margin: 12px 0 6px;
    }
    .sources {
        display: flex;
        justify-content: center;
        align-items: center;
        gap: 10px;
        margin: 10px 0;
        color: var(--rail-muted, #887664);
        font-size: 12px;
    }
    .sources button {
        padding: 4px 14px;
        font-size: 12px;
        line-height: 16px;
    }
    .unavailable :global(button) {
        opacity: 0.45;
    }
    .reason {
        max-width: 140px;
        color: var(--rail-muted, #887664);
        text-align: center;
    }
    .trains {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        align-items: flex-start;
        gap: 10px;
        margin-top: 6px;
    }
    .depot-entry {
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .remaining {
        text-align: right;
    }
    .help {
        max-width: 140px;
        text-align: right;
        font-weight: 600;
    }
    .short {
        color: var(--rail-danger, #b3413a);
    }
    .traded {
        display: flex;
        justify-content: flex-end;
        align-items: center;
        gap: 5px;
    }
    small {
        color: var(--rail-text, #5e675f);
    }
    header button {
        padding: 7px 12px;
        font: inherit;
        cursor: pointer;
        background: var(--rail-surface-raised, #efe7db);
        border: 1px solid var(--rail-border, #c7b8a6);
        border-radius: 4px;
    }
    header button:disabled {
        opacity: 0.5;
        cursor: default;
    }
    .purchased {
        margin-top: 10px;
        justify-content: center;
    }
    .purchased-train {
        display: inline-flex;
        align-items: center;
        gap: 8px;
    }
    .bought {
        display: contents;
    }
    /* A title's additions line up in columns: the train, then what the title adds beside it. */
    .purchased.rows {
        display: grid;
        grid-template-columns: repeat(3, auto);
        gap: 6px 10px;
    }
    .rows > :first-child {
        grid-column: 1 / -1;
        text-align: center;
    }
    .rows .purchased-train {
        display: grid;
        grid-template-columns: subgrid;
        grid-column: 1 / -1;
        justify-items: start;
    }
    .rows .bought {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        justify-self: end;
    }
    header button:hover:not(:disabled) {
        background: var(--rail-surface-raised, #e5d9c8);
    }
    button:focus-visible {
        outline: 2px solid #a87948;
        outline-offset: 2px;
    }
</style>
