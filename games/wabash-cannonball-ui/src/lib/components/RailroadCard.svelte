<script lang="ts">
    import { RailroadId } from '@tabletop/wabash-cannonball'
    import { LedgerMark } from '$lib/model/session.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { ledgerView } from '$lib/utils/ledgers.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    // A railroad's figures, and in the railroads' own pane a circle per share: who holds each and
    // which are unsold. In the row under the map Income, Dividend and Track do not fit one line
    // at the cards' least width, and the circles would take the map's height; the Players list
    // shows the holdings.
    let { railroadId, holders = false }: { railroadId: RailroadId; holders?: boolean } = $props()

    const gameSession = getGameSession()

    const style = $derived(RAILROAD_STYLE[railroadId])
    const ledger = $derived(ledgerView(gameSession.gameState, railroadId))
    const mark = $derived(gameSession.ledgerMarks.get(railroadId))

    // An unsold share's ring: 1.5 px dots on a 17 px circle, sixteen round the ring.
    const RING_RADIUS = 7.75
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

{#snippet track()}
    <span class="track"
        >Track <span class="mini" style:background={style.fill}></span><b>{ledger.cubesLeft}</b
        ></span
    >
{/snippet}

<div
    class="ledger"
    class:closed={!ledger.open}
    class:auctioned={mark === LedgerMark.Auctioned}
    class:selectable={mark === LedgerMark.Selectable}
    class:building={mark === LedgerMark.Building}
    class:circles={holders}
    data-railroad={railroadId}
>
    <div class="band" style:background={style.fill} style:color={style.text}>
        <span class="short">{style.short}</span>
        <span class="treasury">Treasury <b>${ledger.treasury}</b></span>
    </div>
    {#if ledger.open}
        <div class="row">
            <span>Income <b>${ledger.income}</b></span>
            <span
                >Dividend <b>{ledger.dividend === undefined ? '—' : `$${ledger.dividend}`}</b></span
            >
            {#if holders}
                {@render track()}
            {/if}
        </div>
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
                    <svg class="share open" viewBox="0 0 17 17">
                        <circle cx="8.5" cy="8.5" r={RING_RADIUS} stroke-dasharray="0 {RING_DOT}"
                        ></circle>
                    </svg>
                {/each}
                {#if ledger.unsold === 0}
                    <span class="sold">All sold</span>
                {/if}
            </div>
        {:else}
            <div class="row">
                <span>Shares <b>{ledger.unsold > 0 ? `${ledger.unsold} left` : 'All sold'}</b></span
                >
                {@render track()}
            </div>
        {/if}
    {:else}
        <div class="row muted">Not open</div>
    {/if}
</div>

<style>
    /* A certificate frame round the card. */
    .ledger {
        overflow: hidden;
        border: 1px solid var(--wc-rule);
        border-radius: 2px;
        background: var(--wc-panel);
        box-shadow: var(--wc-certificate);
        font-size: 12.5px;
    }

    /* The railroad being auctioned, or one the player may pick: a solid gold edge. */
    .ledger.auctioned,
    .ledger.selectable {
        border: 2.5px solid var(--wc-gold);
    }

    .ledger.building {
        border: 2.5px solid var(--wc-ink);
    }

    .band {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        padding: 2px 8px;
        font-weight: 700;
    }

    .short {
        font-family: var(--wc-font-display);
        font-size: 14px;
        letter-spacing: 0.04em;
    }

    .treasury {
        font-size: 11.5px;
        font-weight: 600;
    }

    .treasury b {
        font-family: var(--wc-font-display);
        font-size: 13px;
    }

    .row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        min-height: 19px;
        padding: 0 8px;
        color: var(--wc-ink-soft);
    }

    .row b {
        color: var(--wc-ink);
        font-family: var(--wc-font-display);
    }

    .row > span {
        white-space: nowrap;
    }

    .muted,
    .closed .row {
        color: var(--wc-disabled);
    }

    .track {
        display: inline-flex;
        gap: 4px;
        align-items: center;
    }

    .mini {
        width: 9px;
        height: 9px;
        border: 1px solid var(--wc-ink);
        border-radius: 1.5px;
    }

    /* With the share circles, a tighter card: the band, the rows and the text a little smaller. */
    .ledger.circles {
        font-size: 12px;
    }

    .circles .band {
        padding: 1px 8px;
    }

    .circles .row {
        min-height: 17px;
    }

    /* A circle per share on one line: the holders' seat circles, then a dotted ring per unsold
       share, then "All sold" when none is left. Six seats each holding one of the largest
       railroad's six shares fit the line in the pane's width; more would wrap, never overflow. */
    .shares {
        display: flex;
        flex-wrap: wrap;
        gap: 3px;
        align-items: center;
        padding: 3px 8px 5px;
        border-top: 1px solid var(--wc-line);
    }

    .share {
        display: grid;
        flex: none;
        place-items: center;
        box-sizing: border-box;
        width: 17px;
        height: 17px;
        border-radius: 50%;
        font-family: var(--wc-font-display);
        font-size: 10px;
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
        margin-left: 4px;
        color: var(--wc-ink-soft);
        font-size: 11px;
        white-space: nowrap;
    }
</style>
