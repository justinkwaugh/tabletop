<script lang="ts">
    import { SHARES_PER_RAILROAD, type RailroadId } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { ledgerView } from '$lib/utils/ledgers.js'
    import { railroadDefinition } from '$lib/utils/railroads.js'
    import type { RailroadChoice } from '$lib/utils/railroadMarks.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'
    import Stamp from './Stamp.svelte'

    let {
        railroadId,
        selected = false,
        choice
    }: {
        railroadId: RailroadId
        selected?: boolean
        choice?: RailroadChoice
    } = $props()

    const gameSession = getGameSession()

    const style = $derived(RAILROAD_STYLE[railroadId])
    const definition = $derived(railroadDefinition(railroadId))
    // Figures follow the shown state, so a staged first segment shows what it would earn.
    const ledger = $derived(ledgerView(gameSession.shownState, railroadId))
    const atAuction = $derived(gameSession.gameState.auction?.railroadId === railroadId)
    const shares = Array.from({ length: SHARES_PER_RAILROAD }, (_, index) => index)
</script>

<!-- Each figure carries its column's name for a screen reader; the header row is drawn only. -->
{#snippet cells()}
    <span class="name">
        <span class="short" style:background={style.fill} style:color={style.text}
            >{definition.shortName}</span
        >
        <span class="full">{definition.name}</span>
        {#if ledger.open && ledger.westernBox}
            <span class="western">W {ledger.westernBox}</span>
        {/if}
    </span>
    {#if ledger.open}
        <span class="fig"><span class="label">Treasury</span>${ledger.treasury}</span>
        <span class="fig shares">
            {#if ledger.sharesLeft > 0}
                <span class="dots" aria-hidden="true">
                    {#each shares as share (share)}
                        <i class:on={share < ledger.sharesLeft}></i>
                    {/each}
                </span>
                <span class="label">Shares left</span>{ledger.sharesLeft}
            {:else}
                <span class="sold"><Stamp label="All sold" /></span>
                <span class="none-left"><span class="label">Shares left</span>0</span>
            {/if}
        </span>
        <span class="fig"><span class="label">Income</span>${ledger.income}</span>
        <span class="fig"><span class="label">Value</span>${ledger.value}</span>
        {#if ledger.payouts}
            <span class="fig"><span class="label">Dividend</span>${ledger.payouts.dividend}</span>
            <span class="fig"
                ><span class="label">Final payoff</span>${ledger.payouts.finalPayoff}</span
            >
        {/if}
    {:else}
        <span class="closed">{atAuction ? 'At auction' : 'Up next'}</span>
    {/if}
{/snippet}

{#if choice}
    <button
        type="button"
        class="ledger choosable"
        class:selected
        style:--rr={style.fill}
        aria-label={choice.label}
        disabled={!gameSession.canAct}
        onclick={choice.onchoose}
    >
        {@render cells()}
    </button>
{:else}
    <div class="ledger" class:selected style:--rr={style.fill}>
        {@render cells()}
    </div>
{/if}

<style>
    .ledger {
        display: grid;
        grid-template-columns: var(--ledger-columns);
        align-items: center;
        width: 100%;
        min-height: 22px;
        border-top: 1px solid var(--pr-row-rule);
        color: var(--pr-ink);
        text-align: right;
    }

    .ledger > :global(*) {
        padding: 0 10px;
        white-space: nowrap;
    }

    .ledger.selected {
        background: color-mix(in srgb, var(--rr) 16%, transparent);
        box-shadow: inset 5px 0 0 var(--rr);
    }

    /* A choice wears the lit navy ring, and is tall enough to tap. */
    .ledger.choosable {
        min-height: 34px;
        outline: 2px solid var(--pr-lit);
        outline-offset: -2px;
        background: var(--pr-lit-fill);
        cursor: pointer;
    }

    /* While a save is in flight. */
    .ledger.choosable:disabled {
        outline-color: var(--pr-line);
        background: var(--pr-pill);
        cursor: default;
    }

    .name {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        overflow: hidden;
        text-align: left;
    }

    .short {
        display: inline-flex;
        flex: none;
        align-items: center;
        justify-content: center;
        min-width: 38px;
        height: 20px;
        border: 1px solid var(--pr-frame);
        border-radius: 3px;
        padding: 0 6px;
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 12px;
        font-weight: 700;
    }

    .full {
        overflow: hidden;
        color: var(--pr-ink-soft);
        font-size: 12.5px;
        text-overflow: ellipsis;
    }

    .western {
        flex: none;
        border: 1.3px solid var(--pr-frame);
        border-radius: 3px;
        padding: 0 4px;
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 11px;
        font-weight: 700;
    }

    .fig {
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 14px;
        font-variant-numeric: tabular-nums;
        font-weight: 700;
    }

    .shares {
        display: inline-flex;
        align-items: center;
        justify-content: flex-end;
        gap: 4px;
    }

    .dots {
        display: inline-flex;
        gap: 3px;
    }

    .dots i {
        width: 7px;
        height: 7px;
        border: 1px solid var(--pr-line);
        border-radius: 50%;
    }

    .dots i.on {
        border-color: var(--pr-frame);
        background: var(--rr);
    }

    .label {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }

    .none-left {
        display: none;
    }

    .closed {
        grid-column: 2 / -1;
        color: var(--pr-muted);
        font-size: 12.5px;
        font-style: italic;
        text-align: left;
    }

    @media (max-width: 639px) {
        .ledger > :global(*) {
            padding: 0 4px;
        }

        .full,
        .dots,
        .sold {
            display: none;
        }

        .none-left {
            display: inline;
        }

        .fig {
            font-size: 13px;
        }
    }
</style>
