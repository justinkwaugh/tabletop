<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { ticketView } from '$lib/utils/ledgers.js'
    import { railroadDefinition } from '$lib/utils/railroads.js'
    import HandCounts from './HandCounts.svelte'
    import ShareCertificate from './ShareCertificate.svelte'

    let { playerId }: { playerId: string } = $props()

    const gameSession = getGameSession()

    // Figures follow the shown state, so a staged first segment shows what it would pay.
    const ticket = $derived(ticketView(gameSession.shownState, playerId))
</script>

<div
    class="ticket"
    class:acting={ticket.acting}
    style:--seat={gameSession.colors.getPlayerUiColor(playerId)}
>
    <div class="band">
        <span class="name">{gameSession.getPlayerName(playerId)}</span>
        <span class="cash"><small>Cash</small> ${ticket.cash}</span>
    </div>
    {#each ticket.lines as line (line.railroadId)}
        <div class="line">
            <span class="certs">
                {#each Array.from({ length: line.shares }, (_, index) => index) as share (share)}
                    <ShareCertificate railroadId={line.railroadId} />
                {/each}
            </span>
            <span class="railroad">{railroadDefinition(line.railroadId).shortName}</span>
            {#if line.amount !== undefined}
                <span class="leader"></span>
                <span class="amount">+${line.amount}</span>
            {/if}
        </div>
    {:else}
        <div class="none-yet">No shares yet</div>
    {/each}
    {#if ticket.outlook.kind === 'paid'}
        <div class="total">
            <span>Final payoff</span><span>+${ticket.outlook.finalPayoff}</span>
        </div>
        <div class="total"><span>Final score</span><span>${ticket.outlook.finalScore}</span></div>
    {:else if ticket.outlook.kind === 'called'}
        <HandCounts hand={ticket.hand} />
    {:else}
        <HandCounts hand={ticket.hand} />
        <div class="total">
            <span>{ticket.outlook.next.label}</span><span>+${ticket.outlook.next.amount}</span>
        </div>
        <div class="fine">If it ended now ${ticket.outlook.ifEndedNow}</div>
    {/if}
</div>

<style>
    .ticket {
        border: 1.5px solid var(--pr-line);
        border-left: 8px solid var(--seat);
        border-radius: 5px;
        background: var(--pr-panel);
        padding: 6px 9px;
        color: var(--pr-ink);
    }

    .ticket.acting {
        border-color: var(--seat);
        border-width: 2.5px;
        border-left-width: 8px;
    }

    .band {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        margin-bottom: 4px;
        padding-bottom: 3px;
        border-bottom: 1px solid var(--pr-line);
    }

    .name {
        overflow: hidden;
        font-weight: 800;
        letter-spacing: 0.06em;
        text-overflow: ellipsis;
        text-transform: uppercase;
        white-space: nowrap;
    }

    .cash {
        font-size: 15px;
        font-weight: 800;
        white-space: nowrap;
    }

    .cash small {
        color: var(--pr-muted);
        font-size: 11px;
        font-weight: 500;
    }

    .line {
        display: flex;
        align-items: center;
        gap: 6px;
        height: 20px;
        font-size: 12.5px;
    }

    .certs {
        display: inline-flex;
        align-items: center;
    }

    .railroad {
        color: var(--pr-muted);
        font-size: 11px;
    }

    .leader {
        flex: 1;
        border-bottom: 1px dotted var(--pr-track);
    }

    .amount,
    .total span:last-child {
        font-variant-numeric: tabular-nums;
        font-weight: 700;
    }

    .none-yet {
        color: var(--pr-muted);
        font-size: 12px;
        font-style: italic;
    }

    .total {
        display: flex;
        justify-content: space-between;
        padding-top: 3px;
        border-top: 1px solid var(--pr-line);
        font-size: 12.5px;
        font-weight: 700;
    }

    .fine {
        color: var(--pr-muted);
        font-size: 11px;
        text-align: right;
    }
</style>
