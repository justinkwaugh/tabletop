<script lang="ts">
    import { OrderTie, taxSummary, type MarketStep } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { HistoryRoundEnd } from '$lib/utils/history.js'
    import { kindColor, locomotiveName } from '$lib/utils/locomotives.js'
    import BlankDie from './BlankDie.svelte'
    import PlayerChip from './PlayerChip.svelte'
    import SaleDie from './SaleDie.svelte'

    // A round's end in History, compact, in the round-end summary's style: the next Player Order
    // with each player's move, tax and cash, the tied runs and To the Bank, then the Market Demands
    // bands. A game that ended at its taxes lists the taxes in the order they were paid.
    let { entry, onjump }: { entry: HistoryRoundEnd; onjump: () => void } = $props()

    const gameSession = getGameSession()

    const TIES: Record<OrderTie, string> = {
        [OrderTie.None]: '',
        [OrderTie.First]: 'first',
        [OrderTie.Middle]: 'middle',
        [OrderTie.Last]: 'last'
    }

    const summary = $derived(entry.taxes.metadata ? taxSummary(entry.taxes.metadata) : undefined)
    const rows = $derived.by(() => {
        if (!summary) {
            return []
        }
        const taxes = new Map(summary.lines.map((line) => [line.playerId, line.tax]))
        if (summary.order.length === 0) {
            return summary.lines.map((line) => ({
                playerId: line.playerId,
                moved: undefined,
                tie: OrderTie.None,
                tax: line.tax,
                cash: line.after
            }))
        }
        return summary.order.map((place) => ({
            playerId: place.playerId,
            moved: place.moved,
            tie: place.tie,
            tax: taxes.get(place.playerId) ?? 0,
            cash: place.cash
        }))
    })
    const steps = $derived(entry.market?.metadata?.steps ?? [])

    function moveLabel(moved: number): string {
        return moved > 0 ? `up ${moved}` : moved < 0 ? `down ${-moved}` : 'stayed'
    }

    function changed(step: MarketStep): boolean {
        return step.returned > 0 || step.added > 0 || step.rolls.length > 0
    }

    function dice(count: number): number[] {
        return Array.from({ length: count }, (_, index) => index)
    }

    function onKey(event: KeyboardEvent) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onjump()
        }
    }
</script>

<div class="history-end">
    <div
        class="title"
        role="button"
        tabindex="0"
        title="Show the board after this"
        onclick={onjump}
        onkeydown={onKey}
    >
        Round {entry.round} ended
    </div>
    {#if summary}
        <div class="block">
            <div class="head order-row">
                <span class="label"
                    >{summary.order.length > 0 ? 'Taxes · Player Order' : 'Taxes'}</span
                >
                <span class="n">Tax</span>
                <span class="n">Cash</span>
            </div>
            <ol class="rows">
                {#each rows as row, index (row.playerId)}
                    <li class="order-row">
                        <span class="place">{summary.order.length > 0 ? index + 1 : ''}</span>
                        <span class="who">
                            <PlayerChip playerId={row.playerId} size={22} />
                            <span class="name">{gameSession.getPlayerName(row.playerId)}</span>
                            {#if row.playerId === gameSession.myPlayerId}<span class="you">you</span
                                >{/if}
                        </span>
                        <span class="tie-cell {TIES[row.tie]}">
                            {#if row.moved !== undefined}
                                <span
                                    class="move"
                                    class:up={row.moved > 0}
                                    class:down={row.moved < 0}
                                    role="img"
                                    aria-label={moveLabel(row.moved)}
                                    >{row.moved > 0
                                        ? `▲${row.moved}`
                                        : row.moved < 0
                                          ? `▼${-row.moved}`
                                          : '–'}</span
                                >
                            {/if}
                        </span>
                        <span class="n tax">−<span class="px">${row.tax}</span></span>
                        <span class="n px">${row.cash}</span>
                    </li>
                {/each}
            </ol>
            <div class="bank">
                <span>To the Bank</span><span class="px">${summary.toBank}</span>
            </div>
        </div>
    {/if}
    {#if steps.length > 0}
        <div class="block">
            <div class="head"><span class="label">Market Demands</span></div>
            <ul class="bands">
                {#each steps as step (step.locomotiveId)}
                    {#if changed(step)}
                        <li
                            class="band"
                            style:--kind={kindColor(step.locomotiveId, gameSession.kindPalette)}
                        >
                            <span class="loco">{locomotiveName(step.locomotiveId)}</span>
                            <span class="marks">
                                {#if step.returned > 0}
                                    <span
                                        class="pm"
                                        role="img"
                                        aria-label="{step.returned} {step.returned === 1
                                            ? 'die'
                                            : 'dice'} to the pool"
                                        >−{#each dice(step.returned) as die (die)}<BlankDie
                                                size={14}
                                            />{/each}</span
                                    >
                                {/if}
                                {#if step.added > 0}
                                    <span
                                        class="pm"
                                        role="img"
                                        aria-label="{step.added} {step.added === 1
                                            ? 'die'
                                            : 'dice'} added"
                                        >+{#each dice(step.added) as die (die)}<BlankDie
                                                size={14}
                                            />{/each}</span
                                    >
                                {/if}
                                {#if step.rolls.length > 0}
                                    <span class="rolled">rolled</span>
                                    {#each step.rolls as face, index (index)}
                                        <SaleDie {face} size={14} />
                                    {/each}
                                {/if}
                            </span>
                        </li>
                    {:else}
                        <li class="band plain">
                            <span class="loco">{locomotiveName(step.locomotiveId)}</span>
                            <span class="marks">no change</span>
                        </li>
                    {/if}
                {/each}
            </ul>
        </div>
    {/if}
</div>

<style>
    .history-end {
        overflow: hidden;
        border-radius: 6px;
        background: #dbe3e9;
        box-shadow: inset 0 0 0 1px #a7b8c5;
        padding-bottom: 6px;
    }

    .title {
        background: #25303a;
        color: #f7f9fb;
        cursor: pointer;
        font-size: 14px;
        font-weight: 700;
        padding: 4px 9px;
    }

    .block {
        padding: 4px 9px 0;
    }

    .head {
        border-bottom: 1px solid #b7c5cf;
        margin-bottom: 2px;
        padding-bottom: 2px;
        color: #46596b;
        font:
            700 12px 'Helvetica Neue',
            Arial,
            sans-serif;
        letter-spacing: 0.06em;
        text-transform: uppercase;
    }

    .head.order-row {
        align-items: baseline;
        height: auto;
    }

    .head .label {
        grid-column: 1 / 4;
    }

    .rows {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .order-row {
        display: grid;
        grid-template-columns: 14px minmax(0, 1fr) 34px 40px 40px;
        column-gap: 4px;
        align-items: center;
        height: 27px;
    }

    .n {
        text-align: right;
        white-space: nowrap;
    }

    .px {
        font-family: 'LW Abril', Georgia, serif;
        font-size: 15px;
        font-weight: 400;
        letter-spacing: 0.01em;
    }

    .place {
        font-family: 'LW Abril', Georgia, serif;
        font-size: 14px;
    }

    .who {
        display: flex;
        min-width: 0;
        align-items: center;
        gap: 5px;
    }

    .name {
        min-width: 0;
        overflow: hidden;
        font-size: 14px;
        font-weight: 700;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .you {
        flex: none;
        border-radius: 999px;
        padding: 1px 7px 2px;
        background: #25303a;
        color: #e9eef2;
        font-size: 12px;
        font-weight: 700;
        line-height: 1.2;
    }

    .tie-cell {
        position: relative;
        align-self: stretch;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .tie-cell.first::after,
    .tie-cell.middle::after,
    .tie-cell.last::after {
        position: absolute;
        right: -3px;
        width: 5px;
        border: 1.5px solid #232d36;
        border-left: 0;
        content: '';
    }

    .tie-cell.first::after {
        top: 50%;
        bottom: 0;
        border-bottom: 0;
        border-radius: 0 4px 0 0;
    }

    .tie-cell.middle::after {
        top: 0;
        bottom: 0;
        border-top: 0;
        border-bottom: 0;
    }

    .tie-cell.last::after {
        top: 0;
        bottom: 50%;
        border-top: 0;
        border-radius: 0 0 4px 0;
    }

    .move {
        color: #7d8d99;
        font:
            700 12px 'Helvetica Neue',
            Arial,
            sans-serif;
        white-space: nowrap;
    }

    .move.up {
        color: #1f6b33;
    }

    .move.down {
        color: #9c2632;
    }

    .tax {
        color: #7a3a1a;
    }

    .bank {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        border-top: 3px double #232d36;
        margin-top: 2px;
        padding-top: 2px;
        font-size: 13px;
        font-weight: 700;
    }

    .bands {
        display: flex;
        flex-direction: column;
        gap: 2px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .band {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        min-height: 22px;
        padding: 0 6px;
        border-radius: 5px;
        background: var(--kind);
    }

    .band.plain {
        background: none;
        color: #46596b;
    }

    .loco {
        font-size: 13px;
        font-weight: 700;
        white-space: nowrap;
    }

    .plain .loco {
        font-weight: 400;
    }

    .marks {
        display: inline-flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        align-items: center;
        gap: 2px;
        font-size: 12.5px;
    }

    .plain .marks {
        font-style: italic;
    }

    .pm {
        display: inline-flex;
        align-items: center;
        gap: 1px;
        font-size: 14px;
    }

    .rolled {
        margin: 0 3px 0 4px;
    }
</style>
