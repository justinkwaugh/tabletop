<script lang="ts">
    import { chainSidewaysScroll } from '@tabletop/frontend-components'
    import { trainCertificateName, type Cash } from '@tabletop/18xx'
    import type { MoneyFormat } from '../presentation/money.js'
    import TrainBadge from '../trains/TrainBadge.svelte'
    import PhaseText from './PhaseText.svelte'
    import { TileColors } from '../tiles/tilePresentation.js'
    import {
        certificateRemaining,
        marketCertificates,
        phaseName,
        trainRosterRows,
        type PhaseChartData,
        type PhaseChartDepotState
    } from './phaseChart.js'
    let {
        money,
        chart,
        depotState,
        depotOnly = false,
        onBoard = false,
        currentPhaseId,
        trainColors,
        phaseColors,
        tileColors = TileColors,
        tileColorNames = {},
        bank
    }: {
        money: MoneyFormat
        depotState: PhaseChartDepotState
        depotOnly?: boolean
        onBoard?: boolean
        chart: PhaseChartData
        currentPhaseId: string
        trainColors: Readonly<Record<string, string>>
        phaseColors: Readonly<Record<string, string>>
        tileColors?: Readonly<Record<string, string>>
        tileColorNames?: Readonly<Record<string, string>>
        bank?: { cash: Cash['amount']; broken: boolean }
    } = $props()
    const currentPhase = $derived(chart.phases.find((phase) => phase.id === currentPhaseId))
    const namePhase = (phaseId: string) => phaseName(chart, phaseId)
    const rosterRows = $derived(trainRosterRows(chart.trains))
    const openMarket = $derived(marketCertificates(depotState))
    const showsUpgrades = $derived(chart.trains.some((train) => train.upgrades?.length))
</script>

<div class="phase-chart-content" class:depot={depotOnly} class:on-board={onBoard}>
    <div class="charts">
        {#if !depotOnly}
            <section aria-label="Phases" {@attach chainSidewaysScroll}>
                <table>
                    <thead
                        ><tr
                            ><th>Phase</th><th>Tiles</th>{#if !chart.operatingRoundsHidden}<th
                                    >ORs</th
                                >{/if}<th>Train limit</th><th>Rusts</th><th>Notes</th></tr
                        ></thead
                    >
                    <tbody>
                        {#each chart.phases as phase (phase.id)}
                            <tr
                                class:current={phase.id === currentPhaseId}
                                aria-current={phase.id === currentPhaseId ? 'step' : undefined}
                            >
                                <th scope="row"
                                    ><TrainBadge
                                        name={namePhase(phase.id)}
                                        color={phaseColors[phase.id]}
                                    /></th
                                >
                                <td
                                    ><span
                                        class="colors"
                                        aria-label={phase.tileColors
                                            .map((color) => tileColorNames[color] ?? color)
                                            .join(', ')}
                                    >
                                        {#each phase.tileColors as color (color)}<span
                                                class="tile-color"
                                                style:background={tileColors[color]}
                                                title={tileColorNames[color] ?? color}
                                            ></span>{/each}
                                    </span></td
                                >
                                {#if !chart.operatingRoundsHidden}<td class="number"
                                        >{phase.operatingRounds}</td
                                    >{/if}
                                <td class="number">{phase.trainLimit}</td>
                                <td
                                    ><span class="badges">
                                        {#each chart.trains.filter((train) => train.rustPhaseId === phase.id) as train (train.id)}
                                            <TrainBadge
                                                name={train.id}
                                                color={trainColors[train.id]}
                                            />{#if train.rustNote}<span class="rust-mark">*</span
                                                >{/if}
                                        {:else}<span class="muted">—</span>{/each}
                                    </span></td
                                >
                                <td class="phase-notes"
                                    ><PhaseText
                                        text={phase.notes ?? ''}
                                        {phaseColors}
                                        phaseName={namePhase}
                                    /></td
                                >
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </section>
        {/if}
        {#if onBoard && currentPhase}<div class="phase-summary">
                <span class="summary-item"
                    ><span class="summary-label">Phase</span><TrainBadge
                        name={namePhase(currentPhase.id)}
                        color={phaseColors[currentPhase.id]}
                    /></span
                >
                <span class="summary-item"
                    ><span class="summary-label">Train limit</span><span class="summary-value"
                        >{currentPhase.trainLimit}</span
                    ></span
                >
                {#if bank && (bank.broken || bank.cash !== 'unlimited')}<span class="summary-item"
                        ><span class="summary-label">Bank</span><span
                            class="summary-value"
                            class:broken={bank.broken}
                            >{bank.broken || bank.cash === 'unlimited'
                                ? 'Broken'
                                : money(bank.cash)}</span
                        ></span
                    >{/if}
            </div>{/if}
        <section aria-label="Train roster" {@attach chainSidewaysScroll}>
            <table>
                <thead
                    ><tr
                        ><th>Train</th><th class="money">Price</th>{#if showsUpgrades}<th
                                class="money"
                                title="What trading this train in for a newer one costs">Upgrade</th
                            >{/if}<th class="number">Remaining</th>{#if openMarket.length}<th
                                class="number">Market</th
                            >{/if}<th class="number">Rusted by</th></tr
                    ></thead
                >
                <tbody>
                    {#each rosterRows as { faces, remainingRowSpan, rustRowSpan } (faces[0].id)}
                        {@const train = faces[0]}
                        {@const remaining = depotState.depot.remaining(
                            depotState.inventory,
                            train.id
                        )}
                        {@const inMarket = certificateRemaining(openMarket, train.id)}
                        {@const current =
                            remaining !== 0 &&
                            faces.some((face) =>
                                depotState.availableDefinitionIds.includes(face.id)
                            )}
                        <tr
                            class:current
                            aria-current={current ? 'step' : undefined}
                            class:exhausted={remaining === 0 && inMarket === 0}
                        >
                            <th scope="row"
                                ><span class="badges"
                                    >{#each faces as face (face.id)}<TrainBadge
                                            name={face.name}
                                            color={trainColors[face.id]}
                                        />{#each face.marks ?? [] as mark (mark.description)}<span
                                                class="train-mark"
                                                title={mark.description}
                                                aria-label={mark.description}
                                                ><img
                                                    src={mark.imageUrl}
                                                    alt=""
                                                />{#if mark.label}<span>{mark.label}</span
                                                    >{/if}</span
                                            >{/each}{/each}</span
                                ></th
                            >
                            <td class="money">{money(train.price)}</td>
                            {#if showsUpgrades}<td class="money"
                                    >{#if train.upgrades?.length}<span class="upgrades"
                                            >{#each train.upgrades as upgrade (upgrade.definitionId)}<span
                                                    class="upgrade"
                                                    aria-label={`To a ${trainCertificateName(depotState.depot.trainDefinition(upgrade.definitionId))} for ${money(upgrade.price)}`}
                                                    ><TrainBadge
                                                        name={trainCertificateName(
                                                            depotState.depot.trainDefinition(
                                                                upgrade.definitionId
                                                            )
                                                        )}
                                                        color={trainColors[upgrade.definitionId]}
                                                    />{money(upgrade.price)}</span
                                                >{/each}</span
                                        >{:else}<span class="muted">–</span>{/if}</td
                                >{/if}
                            {#if remainingRowSpan}
                                <td
                                    class="number"
                                    rowspan={remainingRowSpan}
                                    title={remainingRowSpan > 1 || faces.length > 1
                                        ? 'Shared certificates: choose one face'
                                        : undefined}
                                    >{remaining === 'unlimited' ? '∞' : remaining}</td
                                >
                                {#if openMarket.length}<td
                                        class="number"
                                        rowspan={remainingRowSpan}
                                        title={inMarket
                                            ? 'Discarded to the open market, for sale'
                                            : undefined}>{inMarket || ''}</td
                                    >{/if}
                            {/if}
                            {#if rustRowSpan}
                                <td class="number" rowspan={rustRowSpan}
                                    >{#if train.rustTrainIds.length}<span class="badges"
                                            >{#each train.rustTrainIds as trainId (trainId)}<TrainBadge
                                                    name={trainCertificateName(
                                                        depotState.depot.trainDefinition(trainId)
                                                    )}
                                                    color={trainColors[trainId]}
                                                />{/each}{#if train.rustNote}<span class="rust-mark"
                                                    >*</span
                                                >{/if}</span
                                        >{:else}<span class="muted">Permanent</span>{/if}</td
                                >
                            {/if}
                        </tr>
                    {/each}
                </tbody>
            </table>
        </section>
    </div>
    <div class="notes">
        {#each [...new Set(chart.trains.flatMap( (train) => (train.rustNote ? [train.rustNote] : []) ))] as note (note)}<p
            >
                <span class="rust-mark">*</span>
                <PhaseText text={note} {phaseColors} phaseName={namePhase} />
            </p>{/each}
        {#if !depotOnly}{#each chart.notes as note, index (index)}<p>
                    <PhaseText text={note} {phaseColors} phaseName={namePhase} />
                </p>{/each}{/if}
    </div>
</div>

<style>
    .phase-chart-content {
        container-type: inline-size;
        color: var(--rail-text, #463e35);
    }
    .depot .charts {
        grid-template-columns: minmax(0, 1fr);
    }
    .on-board {
        container-type: normal;
    }
    .on-board .charts {
        grid-template-columns: auto auto;
        align-items: start;
        padding-top: 0;
    }
    .on-board .notes {
        contain: inline-size;
    }
    .phase-summary {
        display: flex;
        flex-direction: column;
        gap: 14px;
    }
    .summary-item {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 4px;
        --train-badge-font: 18px;
    }
    .summary-label {
        font-size: 12px;
        font-weight: 600;
        color: var(--rail-muted, #817261);
    }
    .summary-value {
        font-size: 24px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        line-height: 1;
    }
    .summary-value.broken {
        color: var(--rail-negative, #b33a32);
    }
    .exhausted {
        color: var(--rail-muted, #958878);
        opacity: var(--rail-phase-opacity, 0.55);
    }
    .charts {
        display: grid;
        grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr);
        gap: 18px;
        padding: 12px 16px 8px;
    }
    section {
        overflow-x: auto;
    }
    table {
        border-collapse: collapse;
        width: 100%;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }
    th,
    td {
        padding: 3px 5px;
        text-align: left;
        height: 18px;
    }
    thead th {
        font-size: 10px;
        color: var(--rail-text, #817261);
        font-weight: 600;
        border-bottom: 1px solid var(--rail-border, #cfc1ae);
    }
    tbody tr + tr {
        border-top: 1px solid var(--rail-border, #e9e0d4);
    }
    .phase-notes {
        width: 100%;
        min-width: 185px;
        white-space: normal;
        font-size: 11px;
        line-height: 1.35;
        color: var(--rail-text, #766653);
    }
    .current {
        background: var(--rail-surface-raised, #e9dfcc);
        box-shadow: inset 3px 0 var(--rail-shadow, #786447);
    }
    .number {
        text-align: center;
    }
    .money {
        text-align: right;
    }
    .colors,
    .badges {
        display: flex;
        gap: 3px;
        align-items: center;
    }
    .number .badges {
        justify-content: center;
    }
    .upgrades {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 2px;
    }
    .upgrade {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        white-space: nowrap;
    }
    .train-mark {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        font-size: 11px;
        font-weight: 600;
    }
    .train-mark img {
        height: 15px;
        width: auto;
    }
    /* An asterisk sits at cap height; drop it to the middle of the badges beside it. */
    .rust-mark {
        position: relative;
        top: 0.22em;
    }
    .tile-color {
        width: 14px;
        height: calc(14px * cos(30deg));
        flex-shrink: 0;
        clip-path: polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%);
    }
    .muted {
        color: var(--rail-muted, #958878);
        font-size: 11px;
    }
    .notes {
        padding: 0 16px 12px;
        color: var(--rail-text, #766653);
        font-size: 11px;
        line-height: 1.5;
    }
    p {
        margin: 5px 0 0;
    }
    @container (max-width: 740px) {
        .charts {
            grid-template-columns: 1fr;
            gap: 18px;
        }
    }
</style>
