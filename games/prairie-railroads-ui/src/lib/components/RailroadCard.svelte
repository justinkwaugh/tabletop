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
        acting = false,
        choice
    }: {
        railroadId: RailroadId
        acting?: boolean
        choice?: RailroadChoice
    } = $props()

    const gameSession = getGameSession()

    const style = $derived(RAILROAD_STYLE[railroadId])
    const definition = $derived(railroadDefinition(railroadId))
    // Figures follow the shown state, as the ledger table's do.
    const ledger = $derived(ledgerView(gameSession.shownState, railroadId))
    const atAuction = $derived(gameSession.gameState.auction?.railroadId === railroadId)
    const holders = $derived(
        gameSession.shownState.players
            .map((player) => ({
                playerId: player.playerId,
                shares:
                    gameSession.shownState
                        .holdings(player.playerId)
                        .find((holding) => holding.railroadId === railroadId)?.shares ?? 0
            }))
            .filter((holder) => holder.shares > 0)
    )
    const shares = Array.from({ length: SHARES_PER_RAILROAD }, (_, index) => index)
</script>

<!-- A card per railroad: a band in its colour with the short and full name and the treasury,
     then Income and Dividend, Value and Final payoff, and who holds it with the shares left. -->
{#snippet face()}
    <span class="card-band" style:background={style.fill} style:color={style.text}>
        <b class="short">{definition.shortName}</b>
        <span class="full">{definition.name}</span>
        {#if ledger.open}
            <span class="fig treasury"
                ><span class="label">Treasury</span> <b>${ledger.treasury}</b></span
            >
        {/if}
    </span>
    {#if ledger.open}
        <span class="body">
            <span class="figures">
                <span class="fig"><span class="label">Income</span><b>${ledger.income}</b></span>
                {#if ledger.payouts}
                    <span class="fig"
                        ><span class="label">Dividend</span><b>${ledger.payouts.dividend}</b></span
                    >
                {/if}
                <span class="fig"><span class="label">Value</span><b>${ledger.value}</b></span>
                {#if ledger.payouts}
                    <span class="fig"
                        ><span class="label">Final payoff</span><b>${ledger.payouts.finalPayoff}</b
                        ></span
                    >
                {/if}
            </span>
            <span class="held">
                {#if holders.length > 0}
                    <span class="held-label">Held by</span>
                    {#each holders as holder (holder.playerId)}
                        {@const name = gameSession.getPlayerName(holder.playerId)}
                        <span class="chip"
                            ><span
                                class="initial"
                                aria-hidden="true"
                                style:background={gameSession.colors.getPlayerUiColor(
                                    holder.playerId
                                )}
                                style:color={gameSession.colors.getPlayerTextColorValue(
                                    holder.playerId
                                )}>{name.slice(0, 1)}</span
                            ><span class="name">{name}</span> ×{holder.shares}</span
                        >
                    {/each}
                {/if}
                <span class="shares">
                    {#if ledger.westernBox}
                        <span class="western">W {ledger.westernBox}</span>
                    {/if}
                    {#if ledger.sharesLeft > 0}
                        <span class="dots" aria-hidden="true">
                            {#each shares as share (share)}
                                <i class:on={share < ledger.sharesLeft}></i>
                            {/each}
                        </span>
                        <span><b>{ledger.sharesLeft}</b> left</span>
                    {:else}
                        <Stamp label="All sold" />
                    {/if}
                </span>
            </span>
        </span>
    {:else}
        <span class="closed">{atAuction ? 'At auction' : 'Up next'}</span>
    {/if}
{/snippet}

{#if choice}
    <button
        type="button"
        class="railroad-card pick"
        class:acting
        style:--rr={style.fill}
        aria-label={choice.label}
        disabled={!gameSession.canAct}
        onclick={choice.onchoose}
    >
        {@render face()}
    </button>
{:else}
    <div class="railroad-card" class:acting style:--rr={style.fill}>
        {@render face()}
    </div>
{/if}

<style>
    /* An atlas card: a slate edge with a fine rule just inside it. */
    .railroad-card {
        position: relative;
        display: block;
        flex: none;
        width: 100%;
        box-sizing: border-box;
        overflow: hidden;
        border: 1.5px solid var(--pr-slate);
        border-radius: 10px;
        padding: 0;
        background: var(--pr-card);
        color: var(--pr-ink);
        font-size: 13px;
        text-align: left;
    }

    .railroad-card::after {
        position: absolute;
        inset: 2.5px;
        border: 0.9px solid var(--pr-rule);
        border-radius: 7px;
        content: '';
        pointer-events: none;
    }

    /* The railroad acting now: a dark ink edge. */
    .railroad-card.acting {
        border: 3px solid var(--pr-ink);
    }

    .railroad-card.acting::after {
        inset: 1.5px;
        border-color: var(--pr-ink);
    }

    /* A railroad to pick: the wheat ring's gold, and a press on the card picks it. */
    .railroad-card.pick {
        border: 3px solid var(--pr-grown-ring);
        box-shadow: 0 0 0 2px var(--pr-grown-ring);
        cursor: pointer;
    }

    .railroad-card.pick::after {
        border-color: var(--pr-grown-ring);
    }

    /* While a save is in flight. */
    .railroad-card.pick:disabled {
        border-color: var(--pr-line);
        box-shadow: none;
        cursor: default;
    }

    .railroad-card.pick:disabled::after {
        border-color: var(--pr-line);
    }

    .card-band {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 25px;
        box-sizing: border-box;
        margin: 3px 3px 0;
        border-radius: 6px 6px 2px 2px;
        padding: 2px 8px;
    }

    .short {
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 15px;
        letter-spacing: 0.04em;
    }

    .full {
        flex: 1 1 0;
        min-width: 0;
        font-size: 10.5px;
        font-style: italic;
        line-height: 1.02;
    }

    .treasury {
        font-size: 12px;
        white-space: nowrap;
    }

    .treasury b {
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 15px;
    }

    .body {
        display: block;
        padding: 1px 12px 4px;
    }

    .figures {
        display: grid;
        grid-template-columns: 1fr 1fr;
        column-gap: 18px;
    }

    .figures .fig {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        min-height: 17px;
    }

    .figures .label,
    .held-label {
        color: var(--pr-muted);
        font-style: italic;
    }

    .figures b {
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 14px;
        font-variant-numeric: tabular-nums;
    }

    .held {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 3px 5px;
        margin-top: 2px;
        border-top: 1px solid var(--pr-row-rule);
        padding-top: 3px;
    }

    .held-label {
        margin-right: 2px;
    }

    .chip {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        border-radius: 999px;
        padding: 1px 6px 1px 1px;
        background: var(--pr-pill);
        font-size: 12px;
        font-weight: 700;
    }

    .initial {
        display: inline-flex;
        flex: none;
        align-items: center;
        justify-content: center;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--pr-ink) 45%, transparent);
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 11px;
    }

    .shares {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin-left: auto;
        white-space: nowrap;
    }

    .shares b {
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 14px;
    }

    .dots {
        display: inline-flex;
        gap: 3px;
        margin-right: 2px;
    }

    .dots i {
        width: 8px;
        height: 8px;
        box-sizing: border-box;
        border: 1px solid var(--pr-ink-soft);
        border-radius: 50%;
    }

    .dots i.on {
        border-color: var(--pr-ink);
        background: var(--rr);
    }

    .western {
        border: 1px solid var(--pr-line);
        border-radius: 8px;
        padding: 0 6px;
        background: var(--pr-pill);
        font-size: 11.5px;
    }

    .closed {
        display: block;
        padding: 5px 12px 8px;
        color: var(--pr-muted);
        font-style: italic;
    }

    .railroad-card.acting .closed {
        color: var(--pr-ink);
        font-style: normal;
        font-weight: 700;
    }
</style>
