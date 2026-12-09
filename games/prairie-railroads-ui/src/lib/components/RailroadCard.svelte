<script lang="ts">
    import type { RailroadId } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { ledgerView } from '$lib/utils/ledgers.js'
    import { railroadDefinition } from '$lib/utils/railroads.js'
    import type { RailroadChoice } from '$lib/utils/railroadMarks.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'
    import SeatCircle from './SeatCircle.svelte'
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
    // A seat circle per share held, in seat order (two shares are two circles), then a dotted
    // ring per unsold share.
    const circles = $derived(
        holders.flatMap((holder) =>
            Array.from({ length: holder.shares }, (_, index) => ({
                key: `${holder.playerId}:${index}`,
                playerId: holder.playerId
            }))
        )
    )
    const sharesLeft = $derived(ledger.open ? ledger.sharesLeft : 0)
    const rings = $derived(Array.from({ length: sharesLeft }, (_, index) => index))
    const sharesSaid = $derived(
        `Shares: ${[
            ...holders.map(
                (holder) => `${gameSession.getPlayerName(holder.playerId)} ${holder.shares}`
            ),
            sharesLeft > 0 ? `${sharesLeft} left` : 'all sold'
        ].join(', ')}`
    )
</script>

<!-- A card per railroad: a band in its colour with the short and full name and the treasury,
     then Income and Dividend, Value and Final payoff, and one line for its shares: a seat circle
     per share held and a dotted ring per unsold share, or the stamp. -->
{#snippet face()}
    <span class="card-band" style:background={style.fill} style:color={style.band}>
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
            <span class="shares-line">
                <!-- One image for the line, named "Shares: Dana 2, Rhys 1, 2 left". -->
                <span class="shares" role="img" aria-label={sharesSaid}>
                    <span class="shares-label">Shares</span>
                    <span class="marks">
                        {#each circles as circle (circle.key)}
                            <SeatCircle playerId={circle.playerId} />
                        {/each}
                        {#each rings as ring (ring)}
                            <i class="share-ring"></i>
                        {/each}
                    </span>
                </span>
                {#if ledger.westernBox || ledger.sharesLeft === 0}
                    <!-- The Western Build box, then the stamp, at the line's right; drawn a
                         little smaller so they fit the line. -->
                    <span class="line-end">
                        {#if ledger.westernBox}
                            <span class="western">W {ledger.westernBox}</span>
                        {/if}
                        {#if ledger.sharesLeft === 0}
                            <span aria-hidden="true"><Stamp label="All sold" /></span>
                        {/if}
                    </span>
                {/if}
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
        min-height: 22px;
        box-sizing: border-box;
        margin: 2px 2px 0;
        border-radius: 6px 6px 2px 2px;
        padding: 1px 8px;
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
        padding: 0 10px 2px;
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
        min-height: 15px;
    }

    .figures .label,
    .shares-label {
        color: var(--pr-muted);
        font-style: italic;
    }

    .figures b {
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 14px;
        font-variant-numeric: tabular-nums;
    }

    /* One line: "Shares", a seat circle per share held and a dotted ring per unsold share, then
       the Western Build box and the stamp at the right. */
    .shares-line {
        display: flex;
        align-items: center;
        gap: 6px;
        min-height: 22px;
        margin-top: 1px;
        border-top: 1px solid var(--pr-row-rule);
        padding-top: 2px;
    }

    .shares {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }

    .marks {
        --circle-size: 18px;
        --circle-font: 11px;

        display: inline-flex;
        align-items: center;
        gap: 2px;
    }

    .share-ring {
        width: 18px;
        height: 18px;
        box-sizing: border-box;
        border: 1.5px dotted var(--pr-ink-soft);
        border-radius: 50%;
    }

    .line-end {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        margin-left: auto;
        white-space: nowrap;
        zoom: 0.8;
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
        padding: 3px 10px 4px;
        color: var(--pr-muted);
        font-style: italic;
    }

    .railroad-card.acting .closed {
        color: var(--pr-ink);
        font-style: normal;
        font-weight: 700;
    }
</style>
