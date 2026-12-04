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
                {ticket.final ? shareCount(line.shares) : `+$${line.amount}`}
            </span>
        </div>
    {/each}
    {#if !ticket.final}
        <div class="total">
            <span>Next dividend</span>
            <span>{ticket.nextDividend === undefined ? '–' : `+$${ticket.nextDividend}`}</span>
        </div>
    {/if}
</div>

<style>
    /* A certificate frame, its left edge in the seat's colour. */
    .ticket {
        border: 1px solid var(--wc-rule);
        border-left: 7px solid var(--seat);
        border-radius: 2px;
        padding: 6px 10px;
        background: var(--wc-panel);
        box-shadow: var(--wc-certificate);
        color: var(--wc-ink);
    }

    .ticket.acting {
        border-color: var(--seat);
        border-width: 2.5px 2.5px 2.5px 7px;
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

    .name {
        overflow: hidden;
        font-family: var(--wc-font-display);
        font-weight: 700;
        letter-spacing: 0.08em;
        text-overflow: ellipsis;
        text-transform: uppercase;
        white-space: nowrap;
    }

    .cash {
        font-family: var(--wc-font-display);
        font-size: 16px;
        font-weight: 700;
        white-space: nowrap;
    }

    .cash small {
        color: var(--wc-muted);
        font-family: var(--wc-font-text);
        font-size: 12px;
        font-weight: 500;
    }

    .line {
        display: flex;
        align-items: center;
        gap: 6px;
        min-height: 22px;
        font-size: 13px;
    }

    .shares {
        display: inline-flex;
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
        font-family: var(--wc-font-display);
        font-variant-numeric: tabular-nums;
        font-weight: 700;
    }

    .total {
        display: flex;
        justify-content: space-between;
        margin-top: 2px;
        padding-top: 3px;
        border-top: 1px solid var(--wc-line);
        font-size: 14px;
        font-weight: 700;
    }
</style>
