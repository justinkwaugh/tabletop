<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { ticketView } from '$lib/utils/ledgers.js'
    import { railroadDefinition } from '$lib/utils/railroads.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'
    import HandCounts from './HandCounts.svelte'

    let { playerId }: { playerId: string } = $props()

    const gameSession = getGameSession()

    // Figures follow the shown state, so a staged first segment shows what it would pay.
    const ticket = $derived(ticketView(gameSession.shownState, playerId))
</script>

<!-- Preussische Ostbahn's passbook: a head band in the seat's colour, three figures, then a stamp
     per railroad held and the hand. -->
<div
    class="ticket"
    class:acting={ticket.acting}
    style:--seat={gameSession.colors.getPlayerUiColor(playerId)}
>
    <div class="band" style:color={gameSession.colors.getPlayerTextColorValue(playerId)}>
        <span class="name">{gameSession.getPlayerName(playerId)}</span>
        {#if ticket.acting}<span class="tag">to act</span>{/if}
    </div>
    <div class="body">
        <div class="figures">
            <div><small>Cash</small><b>${ticket.cash}</b></div>
            {#if ticket.outlook.kind === 'paid'}
                <div><small>Final payoff</small><b>+${ticket.outlook.finalPayoff}</b></div>
                <div><small>Final score</small><b>${ticket.outlook.finalScore}</b></div>
            {:else if ticket.outlook.kind === 'playing'}
                <div>
                    <small>{ticket.outlook.next.label}</small><b>+${ticket.outlook.next.amount}</b>
                </div>
                <div>
                    <small>If it ended now</small><b class="soft">${ticket.outlook.ifEndedNow}</b>
                </div>
            {/if}
        </div>
        <div class="row">
            <span class="stamps">
                {#each ticket.lines as line (line.railroadId)}
                    <span
                        class="stamp"
                        style:background={RAILROAD_STYLE[line.railroadId].fill}
                        style:color={RAILROAD_STYLE[line.railroadId].text}
                        >{railroadDefinition(line.railroadId).shortName}{#if line.shares > 1}<small
                                >×{line.shares}</small
                            >{/if}</span
                    >
                {:else}
                    <span class="none-yet">No shares yet</span>
                {/each}
            </span>
            {#if ticket.outlook.kind !== 'paid'}
                <HandCounts hand={ticket.hand} />
            {/if}
        </div>
    </div>
</div>

<style>
    .ticket {
        overflow: hidden;
        border: 1.5px solid var(--pr-slate);
        border-radius: 6px;
        background: var(--pr-card);
        color: var(--pr-ink);
    }

    .ticket.acting {
        outline: 3px solid var(--seat);
        outline-offset: 1px;
    }

    .band {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 3px 10px;
        background: var(--seat);
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 17px;
        font-weight: 700;
    }

    .name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .tag {
        flex: none;
        font-family: 'Prairie Baskerville', Georgia, serif;
        font-size: 11px;
        font-style: italic;
        font-weight: 400;
    }

    .body {
        padding: 6px 10px 8px;
    }

    .figures {
        display: grid;
        grid-template-columns: 1fr 1fr 1fr;
        column-gap: 6px;
    }

    .figures small {
        display: block;
        color: var(--pr-muted);
        font-size: 11px;
        font-style: italic;
        font-variant: small-caps;
        letter-spacing: 0.04em;
        line-height: 1.3;
    }

    .figures b {
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 20px;
        font-variant-numeric: tabular-nums;
        font-weight: 700;
    }

    .figures b.soft {
        color: var(--pr-muted);
        font-size: 16px;
    }

    .row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        min-height: 22px;
        margin-top: 5px;
    }

    .stamps {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
    }

    .stamp {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 40px;
        height: 22px;
        border: 1px solid var(--pr-frame);
        border-radius: 3px;
        padding: 0 6px;
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 12px;
        font-weight: 700;
    }

    .stamp small {
        margin-left: 3px;
        font-size: 11px;
    }

    .none-yet {
        color: var(--pr-muted);
        font-size: 12.5px;
        font-style: italic;
    }
</style>
