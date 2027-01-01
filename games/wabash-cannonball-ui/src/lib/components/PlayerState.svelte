<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'
    import { ticketView } from '$lib/utils/tickets.js'

    let { playerId }: { playerId: string } = $props()

    const gameSession = getGameSession()

    const ticket = $derived(ticketView(gameSession.gameState, playerId))

    function shareCount(shares: number): string {
        return shares === 1 ? '1 share' : `${shares} shares`
    }
</script>

<div
    class="ticket"
    class:acting={ticket.acting}
    style:--seat={gameSession.colors.getPlayerUiColor(playerId)}
    data-player={playerId}
>
    <div class="band">
        <span class="name">{gameSession.getPlayerName(playerId)}</span>
        <span class="cash"
            ><small>{ticket.final ? 'Final cash' : 'Cash'}</small> ${ticket.cash}</span
        >
    </div>
    {#each ticket.lines as line (line.railroadId)}
        <div class="line">
            <span class="shares">
                {#each Array.from({ length: line.shares }, (_, index) => index) as share (share)}
                    <span class="share" style:background={RAILROAD_STYLE[line.railroadId].fill}
                    ></span>
                {/each}
            </span>
            <span class="railroad">{RAILROAD_STYLE[line.railroadId].short}</span>
            <span class="leader"></span>
            <span class="amount">
                {ticket.dividends ? `+$${line.amount}` : shareCount(line.shares)}
            </span>
        </div>
    {/each}
    {#if ticket.dividends}
        <div class="total">
            <span>{ticket.dividends === 'last' ? 'Last dividend' : 'Next dividend'}</span>
            <span>{ticket.total === undefined ? '–' : `+$${ticket.total}`}</span>
        </div>
    {/if}
</div>

<style>
    /* A flat card, its left edge in the seat's colour, and an edge in that colour
       all round while the seat acts. */
    .ticket {
        padding: 10px 14px 10px 19px;
        border-radius: var(--wc-radius);
        background: var(--wc-panel);
        box-shadow: inset 7px 0 0 var(--seat);
        color: var(--wc-ink);
        font-size: 14px;
    }

    /* Drawn as inset shadows, so the edges follow the rounded corners with no mitred joins; the
       table's cream ring round it, as round a railroad in play, so a dark seat still stands out
       on the dark table. */
    .ticket.acting {
        box-shadow:
            inset 7px 0 0 var(--seat),
            inset 0 0 0 3px var(--seat);
        outline: 2px solid var(--wc-on-table);
        outline-offset: 2px;
    }

    .band {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 4px;
        padding-bottom: 3px;
        border-bottom: 1px solid var(--wc-line);
    }

    /* A long name gives way to the cash, ending in "…". */
    .name {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        font-size: 15px;
        font-weight: 650;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .cash {
        flex: none;
        font-size: 16px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    .cash small {
        color: var(--wc-muted);
        font-size: 13px;
        font-weight: 500;
    }

    .line {
        display: flex;
        align-items: center;
        gap: 6px;
        min-height: 22px;
        font-size: 13px;
    }

    /* A railroad's shares side by side, a hair apart so two read as two. */
    .shares {
        display: inline-flex;
        gap: 2px;
    }

    .share {
        width: 14px;
        height: 10px;
        border: 1px solid var(--wc-ink);
    }

    .leader {
        flex: 1;
        border-bottom: 1px dotted var(--wc-line);
    }

    .amount,
    .total span:last-child {
        font-variant-numeric: tabular-nums;
        font-weight: 700;
    }

    /* With no shares held, the band's rule is the only one over the total. */
    .band + .total {
        margin-top: 0;
        padding-top: 0;
        border-top: 0;
    }

    .total {
        display: flex;
        justify-content: space-between;
        margin-top: 2px;
        padding-top: 3px;
        border-top: 1px solid var(--wc-line);
        font-size: 14px;
        font-weight: 600;
    }
</style>
