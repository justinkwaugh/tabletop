<script lang="ts">
    import { purchaseAssetKey } from '../finance/purchaseAssets.js'
    import { cashText, currencyAffixes } from '../presentation/money.js'
    import { assert, assertExists } from '@tabletop/common'
    import {
        cashOwnedBy,
        getCompany,
        isCompanyPurchaseOffer,
        isObsoleteTrain,
        trainCertificateName
    } from '@tabletop/18xx'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import DecisionResponse from '../finance/DecisionResponse.svelte'
    import TrainBadge from './TrainBadge.svelte'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    let {
        session,
        trainColors
    }: { session: EighteenXXSessionView; trainColors: Readonly<Record<string, string>> } = $props()
    const money = $derived(session.presentation.money)
    /** What a selling company holds, for buying trains to move money between companies. */
    const treasury = (companyId: string) =>
        cashText(money, cashOwnedBy(session.gameState, { kind: 'company', companyId }))
    const request = $derived(session.trainBuying.selection.purchase?.value)
    const response = $derived.by(() => {
        const offer = session.gameState.purchaseOffer
        if (offer?.asset.kind !== 'train') return undefined
        assert(isCompanyPurchaseOffer(offer), 'Only a company buys a train')
        return offer
    })
    const companies = $derived.by(() => {
        const groups = new Map<string, typeof session.trainBuying.companyChoices>()
        for (const choice of session.trainBuying.companyChoices) {
            if (
                choice.source !== session.trainBuying.source ||
                choice.request.seller.kind !== 'company'
            )
                continue
            const id = choice.request.seller.companyId
            const group = groups.get(id)
            if (group) group.push(choice)
            else groups.set(id, [choice])
        }
        return [...groups].map(([companyId, trains]) => ({ companyId, trains }))
    })
    const selectedTrain = $derived.by(() => {
        const asset = response?.asset ?? request?.asset
        if (asset?.kind !== 'train') return undefined
        const train = session.gameState.trainInventory.trains.find(
            (train) => train.id === asset.trainId
        )
        assertExists(train, 'Selected purchase requires a train')
        return train
    })
    const selectedDefinition = $derived(
        selectedTrain && session.trainDepot.trainDefinition(selectedTrain.definitionId)
    )
    const selectedMark = $derived(
        selectedTrain && session.presentation.trainBadgeMark?.(session.gameState, selectedTrain)
    )
</script>

<div class="company-trains">
    {#if response?.asset.kind === 'train' && selectedDefinition && selectedTrain}
        <DecisionResponse
            label="Train purchase response"
            disabled={!session.decisions.canResolve ||
                !session.validActionTypes.includes('RespondToPurchaseOffer')}
            onAccept={() => session.decisions.respondToPurchaseOffer(true)}
            onDecline={() => session.decisions.respondToPurchaseOffer(false)}
        >
            <CompanyToken
                appearance={session.mapView.stations[response.buyer.companyId]}
                size={24}
            />
            <strong>{session.actionCompanyName(response.buyer.companyId)}</strong>
            <span>offers {money(response.price)} for</span>
            <TrainBadge
                name={trainCertificateName(selectedDefinition)}
                color={trainColors[selectedDefinition.id]}
                obsolete={isObsoleteTrain(selectedTrain)}
                mark={selectedMark}
            />
            <span>from</span>
            {#if response.seller.kind === 'company'}
                <CompanyToken
                    appearance={session.mapView.stations[response.seller.companyId]}
                    size={24}
                />
            {/if}
            <span>{session.ownerName(response.seller)}</span>
        </DecisionResponse>
    {:else if request && selectedDefinition && selectedTrain}
        <div class="summary">
            {#if request.seller.kind === 'company'}
                <CompanyToken
                    appearance={session.mapView.stations[request.seller.companyId]}
                    size={24}
                />
            {/if}
            <strong>{session.ownerName(request.seller)}</strong>
            {#if request.seller.kind === 'company'}<span class="treasury"
                    >has {treasury(request.seller.companyId)}</span
                >{/if}
            <TrainBadge
                name={trainCertificateName(selectedDefinition)}
                color={trainColors[selectedDefinition.id]}
                obsolete={isObsoleteTrain(selectedTrain)}
                mark={selectedMark}
            />
        </div>
        <div class="controls">
            <label
                >Price <span>{currencyAffixes(money).before}</span><input
                    aria-label="Train price"
                    type="number"
                    min={session.trainBuying.companyPriceRange?.minimum ?? 1}
                    max={session.trainBuying.companyPriceRange?.maximum}
                    step={session.trainBuying.companyPriceRange?.multipleOf ?? 1}
                    value={request.price}
                    oninput={(event) =>
                        session.trainBuying.setCompanyTrainPrice(Number(event.currentTarget.value))}
                /></label
            >
            <button
                class="action-button"
                disabled={!session.decisions.canResolve ||
                    !session.trainBuying.companyEvaluation ||
                    !!session.trainBuying.companyEvaluation.reason}
                onclick={() => session.trainBuying.buyCompanyTrain()}
                >{session.trainBuying.source === 'mine' ? 'Buy' : 'Offer'}</button
            >
        </div>
        {#each session.trainBuying.companyContributions as contribution (session.ownerName(contribution.from))}<p
                role="status"
                data-train-contribution
            >
                {session.ownerName(contribution.from)} pays {money(contribution.amount)} toward it.
            </p>{/each}
        {#if session.trainBuying.companyEvaluation?.reason}<p role="status">
                {session.trainBuying.companyEvaluation.reason}
            </p>{/if}
    {:else}
        <div class="choices">
            {#each companies as { companyId, trains } (companyId)}
                <div class="company" role="group" aria-label={session.actionCompanyName(companyId)}>
                    <div class="company-heading">
                        <CompanyToken appearance={session.mapView.stations[companyId]} size={24} />
                        <strong>{session.actionCompanyName(companyId)}</strong>
                        <span class="treasury">{treasury(companyId)}</span>
                    </div>
                    <div class="company-roster">
                        {#each trains as choice (purchaseAssetKey(choice.request.asset))}
                            <button
                                class="train"
                                disabled={!session.decisions.canResolve}
                                onclick={() =>
                                    session.trainBuying.selectCompanyTrain(choice.request)}
                            >
                                <TrainBadge
                                    name={session.certificateName(choice.definitionId)}
                                    color={trainColors[choice.definitionId]}
                                    obsolete={isObsoleteTrain(choice.train)}
                                    mark={session.presentation.trainBadgeMark?.(
                                        session.gameState,
                                        choice.train
                                    )}
                                />
                            </button>
                        {/each}
                    </div>
                </div>
            {:else}<span class="none">No trains available</span>{/each}
        </div>
    {/if}
</div>

<style>
    .company-trains {
        font-size: 13px;
        color: var(--rail-text, #514536);
    }
    .summary,
    .controls,
    .choices,
    label {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 8px;
    }
    .controls {
        margin-top: 8px;
    }
    button {
        background: var(--rail-surface-raised, #efe7db);
        border: 1px solid var(--rail-border, #c7b8a6);
        border-radius: 4px;
        padding: 6px 10px;
        color: inherit;
        font: inherit;
        cursor: pointer;
    }
    button:hover:not(:disabled) {
        background: var(--rail-surface-raised, #e5d9c8);
    }
    button:disabled {
        opacity: 0.5;
        cursor: default;
    }
    .choices {
        display: grid;
        grid-template-columns: max-content max-content;
        justify-content: center;
        gap: 8px 16px;
    }
    .none {
        grid-column: 1 / -1;
    }
    .company {
        display: grid;
        grid-template-columns: subgrid;
        grid-column: 1 / -1;
        align-items: center;
    }
    .company-heading,
    .company-roster {
        display: flex;
        align-items: center;
        gap: 6px;
    }
    .company-roster {
        flex-wrap: wrap;
    }
    .train {
        display: flex;
        align-items: center;
        padding: 4px;
        border: 0;
    }
    strong {
        font-weight: 600;
    }
    .treasury {
        color: var(--rail-muted, #887664);
        font-size: 12px;
    }
    input {
        width: 76px;
        padding: 4px 6px;
        border: 1px solid var(--rail-border, #c7b8a6);
        border-radius: 3px;
        background: transparent;
        font: inherit;
        color: inherit;
    }
    label {
        gap: 4px;
    }
    p {
        text-align: center;
        margin: 6px 0 0;
        font-size: 12px;
    }
</style>
