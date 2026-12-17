<script lang="ts">
    import { chainSidewaysScroll } from '@tabletop/frontend-components'
    import type { MoneyFormat } from '../presentation/money.js'
    import './playerTint.css'
    import type { GameAction } from '@tabletop/common'
    import type { StationAppearance } from '../maps/stationPresentation.js'
    import {
        incompleteRound,
        isOperatingRoundHistory,
        netWorthChange,
        playerIncome,
        playerNetWorth,
        type RoundIncomeHistory
    } from './roundIncomeHistory.js'
    import PlayerName from './PlayerName.svelte'
    import CompanyToken from '../tokens/CompanyToken.svelte'
    import EarningsAmount from '../earnings/EarningsAmount.svelte'
    import EarningsMarkKey from '../earnings/EarningsMarkKey.svelte'
    import { EarningsMarks, earningsMarkSuffix } from '../earnings/earningsMark.js'

    let {
        money,
        rounds,
        players,
        appearances,
        view,
        companyInitials,
        companyName,
        onPreviewMap
    }: {
        money: MoneyFormat
        onPreviewMap: (action: GameAction) => void
        rounds: RoundIncomeHistory[]
        players: { playerId: string; name: string; color: string }[]
        appearances: Readonly<Record<string, StationAppearance>>
        view: 'Company' | 'Player'
        companyInitials: (companyId: string) => string
        companyName: (companyId: string) => string
    } = $props()
    const operatingRounds = $derived(rounds.filter(isOperatingRoundHistory))
    const shownRounds = $derived(view === 'Player' ? rounds : operatingRounds)
    const shownMarks = $derived(
        EarningsMarks.filter((mark) =>
            operatingRounds.some((round) =>
                Object.values(round.companyEarningsMarks).includes(mark)
            )
        )
    )
    const companies = $derived(
        [...new Set(operatingRounds.flatMap((round) => round.companyIds))].map(
            (companyId) => [companyId, companyName(companyId)] as const
        )
    )
</script>

{#if shownRounds.length}
    <div class="table-scroll" {@attach chainSidewaysScroll}>
        <table aria-label="Round history">
            <colgroup>
                <col class="round-column" />
                {#if view === 'Player'}
                    {#each players as player (player.playerId)}<col
                            span="3"
                            class="data-column"
                        />{/each}
                {:else}
                    {#each companies as [companyId], index (companyId)}<col
                            class="data-column"
                            class:shaded={index % 2 === 1}
                        />{/each}
                {/if}
            </colgroup>
            <thead>
                <tr>
                    <th scope="col" rowspan={view === 'Player' ? 2 : 1}>Round</th>
                    {#if view === 'Player'}
                        {#each players as player (player.playerId)}
                            <th
                                scope="colgroup"
                                colspan="3"
                                title={player.name}
                                class="player-tinted-header group-start"
                                style:--player-color={player.color}
                                ><PlayerName name={player.name} color={player.color} /></th
                            >
                        {/each}
                    {:else}
                        {#each companies as [companyId, name], index (companyId)}
                            <th scope="col" aria-label={name} class:group-start={index === 0}>
                                <span class="company">
                                    {#if appearances[companyId]}<CompanyToken
                                            appearance={appearances[companyId]}
                                            size={22}
                                        />{/if}
                                    <span title={name}>{companyInitials(companyId)}</span>
                                </span>
                            </th>
                        {/each}
                    {/if}
                </tr>
                {#if view === 'Player'}
                    <tr class="metrics">
                        {#each players as player (player.playerId)}
                            <th scope="col" class="group-start">Income</th>
                            <th scope="col">Net worth</th>
                            <th scope="col" aria-label="Net worth change from previous round">Δ</th>
                        {/each}
                    </tr>
                {/if}
            </thead>
            <tbody>
                {#if view === 'Player'}
                    {#each rounds as round, roundIndex (roundIndex)}
                        <tr>
                            {@render roundHeader(round)}
                            {#each players as player (player.playerId)}
                                {@const netWorth = playerNetWorth(round, player.playerId)}
                                {@const delta = netWorthChange(rounds, roundIndex, player.playerId)}
                                <td
                                    class="player-tinted-cell group-start"
                                    style:--player-color={player.color}
                                    >{money(playerIncome(round, player.playerId))}</td
                                >
                                <td class="player-tinted-cell" style:--player-color={player.color}
                                    >{netWorth === undefined ? '—' : money(netWorth)}</td
                                >
                                <td class="player-tinted-cell" style:--player-color={player.color}>
                                    {#if delta !== undefined}
                                        <span class:negative={delta < 0}
                                            >{money(Math.abs(delta))}</span
                                        >
                                    {:else}—{/if}
                                </td>
                            {/each}
                        </tr>
                    {/each}
                {:else}
                    {#each operatingRounds as round, roundIndex (roundIndex)}
                        <tr>
                            {@render roundHeader(round)}
                            {#each companies as [companyId], index (companyId)}
                                {@const run = round.companyRuns[companyId]}
                                {@const mark = round.companyEarningsMarks[companyId]}
                                <td class:group-start={index === 0}>
                                    {#if round.companyIncome[companyId] === undefined}—
                                    {:else if run?.routes.length && round.companyIncome[companyId] > 0}<button
                                            class="payout"
                                            onclick={() => onPreviewMap(run)}
                                            aria-label={`Show ${companyName(companyId)} run in ${round.label}${earningsMarkSuffix(mark)}`}
                                            ><EarningsAmount
                                                amount={money(round.companyIncome[companyId])}
                                                {mark}
                                            /></button
                                        >
                                    {:else}<EarningsAmount
                                            amount={money(round.companyIncome[companyId])}
                                            {mark}
                                        />{/if}
                                </td>
                            {/each}
                        </tr>
                    {/each}
                {/if}
            </tbody>
        </table>
    </div>
    {#if view === 'Player'}<p class="history-note">
            Player income includes dividends and private income; only operating rounds pay it. Net
            worth is recorded at each round’s end; unfinished operating rounds show the latest
            snapshot from the round’s start or a completed company turn. Δ is the change since the
            latest earlier round with a recorded net worth.
        </p>{/if}
    {#if view === 'Company' && shownMarks.length}<p class="history-note">
            <EarningsMarkKey marks={shownMarks} />
        </p>{/if}
    {#if shownRounds.some(incompleteRound)}<p class="history-note">
            * Incomplete round: still in progress or only partially recorded. Values include
            recorded income only.{#if view === 'Player'}
                Net worth reflects the latest recorded snapshot in that round.{/if}
        </p>{/if}
{:else}
    <p>No {view === 'Player' ? 'round' : 'operating-round'} history recorded yet.</p>
{/if}

{#snippet roundHeader(round: RoundIncomeHistory)}
    <th scope="row">
        {round.label}
        {#if incompleteRound(round)}<sup>*</sup>{/if}
    </th>
{/snippet}

<style>
    .payout {
        border: 0;
        border-radius: 4px;
        padding: 1px 4px;
        background: transparent;
        color: inherit;
        font: inherit;
        cursor: pointer;
    }
    .payout:hover {
        background: var(--rail-hover, #69554016);
    }
    .payout:focus-visible {
        outline: 2px solid var(--rail-focus, #9e7752);
        outline-offset: 1px;
    }
    .negative {
        color: var(--rail-negative, #b33a32);
    }
    .table-scroll {
        overflow-x: auto;
    }
    .history-note {
        contain: inline-size;
    }
    table {
        width: auto;
        border-collapse: collapse;
        font-size: 13px;
        margin: 0 0 8px;
    }
    th,
    td {
        padding: 4px 13px;
        border-bottom: 1px solid var(--rail-border, #d2c5b7);
        white-space: nowrap;
    }
    th {
        font-weight: 500;
    }
    tr > * + * {
        border-left: 1px solid var(--rail-sheet-rule, #2f3b48);
    }
    .group-start {
        border-left: 2px solid var(--rail-sheet-divider, #5b6d80);
    }
    thead th {
        color: var(--rail-text, #786550);
        font-size: 12px;
    }
    th[scope='row'],
    th[rowspan] {
        text-align: left;
        padding-left: 12px;
    }
    td {
        text-align: center;
        font-variant-numeric: tabular-nums;
    }
    .company {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
    }
    sup {
        font-size: 10px;
        margin-left: 2px;
    }
    .round-column {
        background: var(--rail-hover, #69554008);
    }
    .data-column {
        background: var(--rail-surface, #faf6ee);
    }
    .shaded {
        background: var(--rail-surface-raised, #f0e7d9);
    }
    .player-tinted-cell {
        background: color-mix(
            in srgb,
            var(--player-color) var(--player-tint, 15%),
            var(--rail-surface, #222c37)
        );
    }
    tbody tr:hover .player-tinted-cell {
        background: color-mix(
            in srgb,
            var(--rail-text, #e3e9ef) 9%,
            color-mix(
                in srgb,
                var(--player-color) var(--player-tint, 15%),
                var(--rail-surface, #222c37)
            )
        );
    }
    thead {
        background: var(--rail-hover, #69554012);
    }
    .metrics {
        background: var(--rail-hover, #69554008);
    }
    tbody tr:hover {
        background-color: var(--rail-hover, #69554016);
    }
    p {
        font-size: 11px;
        color: var(--rail-muted, #8b7b6b);
        margin: 8px 0;
    }
</style>
