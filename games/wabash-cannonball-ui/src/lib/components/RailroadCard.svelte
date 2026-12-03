<script lang="ts">
    import { RailroadId } from '@tabletop/wabash-cannonball'
    import { LedgerMark } from '$lib/model/session.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { ledgerView } from '$lib/utils/ledgers.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    // A railroad's figures, and in the railroads' own pane who holds its shares. In the row under
    // the map a Held by row would take the map's height; the Players list shows the holdings.
    let { railroadId, holders = false }: { railroadId: RailroadId; holders?: boolean } = $props()

    const gameSession = getGameSession()

    const style = $derived(RAILROAD_STYLE[railroadId])
    const ledger = $derived(ledgerView(gameSession.gameState, railroadId))
    const mark = $derived(gameSession.ledgerMarks.get(railroadId))

    // A holder's chip shows only the seat's token, so its name says whose it is and how many.
    function holderName(playerId: string, shares: number): string {
        return `${gameSession.getPlayerName(playerId)}, ${shares} ${shares > 1 ? 'shares' : 'share'}`
    }
</script>

<div
    class="ledger"
    class:closed={!ledger.open}
    class:auctioned={mark === LedgerMark.Auctioned}
    class:selectable={mark === LedgerMark.Selectable}
    class:building={mark === LedgerMark.Building}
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
        </div>
        <div class="row">
            <span>Shares <b>{ledger.unsold > 0 ? `${ledger.unsold} left` : 'All sold'}</b></span>
            <span class="track"
                >Track <span class="mini" style:background={style.fill}></span><b
                    >{ledger.cubesLeft}</b
                ></span
            >
        </div>
    {:else}
        <div class="row muted">Not open</div>
    {/if}
    {#if holders && ledger.holders.length > 0}
        <div class="holders">
            <span class="label">Held by</span>
            {#each ledger.holders as holder (holder.playerId)}
                <span
                    class="holder"
                    role="img"
                    aria-label={holderName(holder.playerId, holder.shares)}
                >
                    <span
                        class="token"
                        style:background={gameSession.colors.getPlayerBgColorValue(holder.playerId)}
                        style:color={gameSession.colors.getPlayerTextColorValue(holder.playerId)}
                        >{gameSession.playerInitial(holder.playerId)}</span
                    >
                    {#if holder.shares > 1}
                        <span class="count">×{holder.shares}</span>
                    {/if}
                </span>
            {/each}
        </div>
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

    /* Who holds the shares: a chip per holder, the seat's token and, from two shares, the count.
       Six chips, a full table, fit on the label's line. */
    .holders {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 6px;
        align-items: center;
        padding: 4px 8px 6px;
        border-top: 1px solid var(--wc-line);
        color: var(--wc-ink);
    }

    .label {
        color: var(--wc-muted);
    }

    .holder {
        display: inline-flex;
        flex: none;
        gap: 2px;
        align-items: center;
        font-weight: 700;
    }

    .holder .token {
        display: grid;
        flex: none;
        place-items: center;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        font-family: var(--wc-font-display);
        font-size: 11px;
    }

    .count {
        flex: none;
        font-family: var(--wc-font-display);
    }
</style>
