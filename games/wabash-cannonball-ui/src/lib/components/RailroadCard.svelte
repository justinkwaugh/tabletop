<script lang="ts">
    import { RailroadId } from '@tabletop/wabash-cannonball'
    import { LedgerMark } from '$lib/model/session.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { ledgerView } from '$lib/utils/ledgers.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'
    import TreasuryTrack from './TreasuryTrack.svelte'

    // A railroad's figures, and in the railroads' own pane a circle per share: who holds each and
    // which are unsold. In the row under the map Income, Dividend and Track do not fit one line
    // at the cards' least width, and the circles would take the map's height; the Players list
    // shows the holdings.
    let { railroadId, holders = false }: { railroadId: RailroadId; holders?: boolean } = $props()

    const gameSession = getGameSession()

    const style = $derived(RAILROAD_STYLE[railroadId])
    const ledger = $derived(ledgerView(gameSession.gameState, railroadId))
    const mark = $derived(gameSession.ledgerMarks.get(railroadId))

    // An unsold share's ring: 1.5 px dots on a 22 px circle, sixteen round the ring.
    const RING_RADIUS = 10.25
    const RING_DOT = (2 * Math.PI * RING_RADIUS) / 16

    // A seat circle per share held, each holder's shares together in the holders' order.
    const held = $derived(
        ledger.holders.flatMap((holder) =>
            Array.from({ length: holder.shares }, () => holder.playerId)
        )
    )

    // The circles carry no names of their own, so the line's one name gives the holdings once:
    // "Shares: Rhys 1, Tovah 2, 2 left", or "…, all sold".
    const sharesName = $derived.by(() => {
        const holdings = ledger.holders.map(
            (holder) => `${gameSession.getPlayerName(holder.playerId)} ${holder.shares}`
        )
        const left = ledger.unsold > 0 ? `${ledger.unsold} left` : 'all sold'
        return `Shares: ${[...holdings, left].join(', ')}`
    })
</script>

<div
    class="ledger"
    class:closed={!ledger.open}
    class:auctioned={mark === LedgerMark.Auctioned}
    class:selectable={mark === LedgerMark.Selectable}
    class:building={mark === LedgerMark.Building}
    class:circles={holders}
    class:marked={mark !== undefined}
    style:--rail={style.fill}
    data-railroad={railroadId}
>
    <div class="band" style:background={style.fill} style:color={style.text}>
        <span class="short">{style.short}</span>
        {#if holders}
            <span class="treasury">Treasury <b>${ledger.treasury}</b></span>
        {:else}
            <!-- Under the map the band carries the treasury and the track left. -->
            <span class="purse"
                ><TreasuryTrack treasury={ledger.treasury} track={ledger.cubesLeft} /></span
            >
        {/if}
    </div>
    {#if ledger.open && holders}
        <!-- The pane's card: three figures, each its name over its value, then the
             shares. -->
        <div class="stats">
            <span class="stat"><span class="label">Income</span><b>${ledger.income}</b></span>
            <span class="stat"
                ><span class="label">Dividend</span><b
                    >{ledger.dividend === undefined ? '—' : `$${ledger.dividend}`}</b
                ></span
            >
            <span class="stat"
                ><span class="label">Track</span><b class="track-left"
                    ><span class="mini" style:background={style.fill}></span>{ledger.cubesLeft}</b
                ></span
            >
        </div>
    {/if}
    {#if ledger.open}
        {#if !holders}
            <!-- Under the map, the three figures as the pane draws them, smaller. -->
            <div class="stats compact">
                <span class="stat"><span class="label">Income</span><b>${ledger.income}</b></span>
                <span class="stat"
                    ><span class="label">Dividend</span><b
                        >{ledger.dividend === undefined ? '—' : `$${ledger.dividend}`}</b
                    ></span
                >
                <span class="stat"
                    ><span class="label">Shares</span><b
                        >{ledger.unsold > 0 ? `${ledger.unsold} left` : 'All sold'}</b
                    ></span
                >
            </div>
        {/if}
        {#if holders}
            <div class="shares" role="img" aria-label={sharesName}>
                {#each held as playerId, index (index)}
                    <span
                        class="share seat"
                        style:background={gameSession.colors.getPlayerBgColorValue(playerId)}
                        style:color={gameSession.colors.getPlayerTextColorValue(playerId)}
                        >{gameSession.playerInitial(playerId)}</span
                    >
                {/each}
                {#each { length: ledger.unsold }, index (index)}
                    <svg class="share open" viewBox="0 0 22 22">
                        <circle cx="11" cy="11" r={RING_RADIUS} stroke-dasharray="0 {RING_DOT}"
                        ></circle>
                    </svg>
                {/each}
                {#if ledger.unsold === 0}
                    <span class="sold">All sold</span>
                {/if}
            </div>
        {/if}
    {:else}
        <div class="row muted unopened">Not open</div>
    {/if}
</div>

<style>
    /* A flat card, its band in the railroad's colour. */
    .ledger {
        position: relative;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        border-radius: var(--wc-radius);
        background: var(--wc-panel);
        font-size: 13.5px;
    }

    /* The railroad on the block, one the player may pick, or the one building: a frame in the
       railroad's colour, drawn over the card so no rule inside crosses it and nothing moves,
       and a ring in the table's cream round the card, so it stands out on the dark table
       whatever the railroad's colour. */
    .ledger.marked {
        outline: 2px solid var(--wc-on-table);
        outline-offset: 2px;
    }

    .ledger.marked::after {
        position: absolute;
        inset: 0;
        border: 3px solid var(--rail);
        border-radius: inherit;
        content: '';
        pointer-events: none;
    }

    .band {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        padding: 4px 10px;
        font-weight: 700;
    }

    .short {
        font-size: 15px;
    }

    .treasury {
        font-size: 13px;
        font-weight: 500;
    }

    .purse {
        font-size: 15px;
    }

    .treasury b {
        font-size: 15px;
        font-weight: 700;
    }

    .row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        min-height: 24px;
        padding: 0 10px;
        color: var(--wc-muted);
    }

    .row:last-child {
        padding-bottom: 3px;
    }

    /* "Not open" centred in the card's body, which keeps the open cards' height. */
    .unopened {
        flex: 1;
        justify-content: center;
    }

    /* In the pane, where each card takes its own height, a closed card keeps some body. */
    .circles .unopened {
        min-height: 72px;
    }

    .muted,
    .closed .row {
        color: var(--wc-disabled);
    }

    .mini {
        width: 9px;
        height: 9px;
        border: 1px solid var(--wc-ink);
        border-radius: 1.5px;
    }

    /* The pane's figures: three columns, each a quiet name over its value. */
    .stats {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
        padding: 8px 12px 6px;
    }

    /* Each figure centred in its column, so the three read as a set. */
    .stat {
        display: flex;
        flex-direction: column;
        gap: 1px;
        align-items: center;
        min-width: 0;
        text-align: center;
    }

    .label {
        color: var(--wc-muted);
        font-size: 12.5px;
    }

    .stat b {
        color: var(--wc-ink);
        font-size: 16px;
        font-variant-numeric: tabular-nums;
        font-weight: 700;
    }

    .compact {
        gap: 6px;
        padding: 6px 10px 8px;
    }

    .compact .label {
        font-size: 12px;
    }

    .compact .stat b {
        overflow: hidden;
        font-size: 14.5px;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .track-left {
        display: inline-flex;
        gap: 6px;
        align-items: center;
    }

    .circles .band {
        padding: 6px 12px;
    }

    /* A circle per share on one line: the holders' seat circles, then a dotted ring per unsold
       share, then "All sold" when none is left. Six seats each holding one of the largest
       railroad's six shares fit the line in the pane's width; more would wrap, never overflow. */
    .shares {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        align-items: center;
        margin: 0 12px;
        padding: 8px 0 10px;
        border-top: 1px solid var(--wc-line);
    }

    .share {
        display: grid;
        flex: none;
        place-items: center;
        box-sizing: border-box;
        width: 22px;
        height: 22px;
        border-radius: 50%;
        font-size: 11.5px;
        font-weight: 700;
        line-height: 1;
    }

    /* Drawn, so the ring keeps its 1.5 px where a border would snap to whole pixels. */
    .share.open circle {
        fill: none;
        stroke: var(--wc-ink-soft);
        stroke-linecap: round;
        stroke-width: 1.5;
    }

    .sold {
        margin-left: 6px;
        color: var(--wc-muted);
        font-size: 13px;
        white-space: nowrap;
    }
</style>
