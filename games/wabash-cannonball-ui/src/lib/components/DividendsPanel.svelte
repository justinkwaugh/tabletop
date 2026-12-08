<script lang="ts">
    import type { GameAction } from '@tabletop/common'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { dividendsView } from '$lib/utils/dividendsView.js'
    import RailroadBadge from './RailroadBadge.svelte'
    import SeatName from './SeatName.svelte'

    // A payout as it happens, for every seat: what each railroad paid a share, then each player's
    // payout railroad by railroad and their total, until Continue. Continue is the viewer's own;
    // it sends nothing.
    let { action }: { action: GameAction } = $props()

    const gameSession = getGameSession()
    const view = $derived(dividendsView(action))
</script>

{#if view}
    <section class="dividends" aria-label={view.title}>
        <div class="head">
            <b class="title">{view.title}</b>
            {#if view.railroadId}
                <span class="reached"
                    ><RailroadBadge railroadId={view.railroadId} /> reached Chicago</span
                >
            {/if}
            <button
                type="button"
                class="continue"
                onclick={() => gameSession.continueFromDividends()}>Continue</button
            >
        </div>
        {#if view.rates.length > 0}
            <ul class="rates" aria-label="Paid a share">
                {#each view.rates as rate (rate.railroadId)}
                    <li>
                        <RailroadBadge railroadId={rate.railroadId} />
                        <b>${rate.perShare}</b><span class="per">a share</span>
                    </li>
                {/each}
            </ul>
        {/if}
        {#if view.players.length > 0}
            <ul class="payouts">
                {#each view.players as player (player.playerId)}
                    <li>
                        <SeatName playerId={player.playerId} />
                        <span class="parts">
                            {#each player.parts as part (part.railroadId)}
                                <span class="part"
                                    ><RailroadBadge railroadId={part.railroadId} /> ${part.amount}</span
                                >
                            {/each}
                        </span>
                        <b class="total">+${player.total}</b>
                    </li>
                {/each}
            </ul>
        {:else}
            <p class="none">No shares paid</p>
        {/if}
        {#if view.notes.length > 0}
            <p class="notes">{view.notes.join(' · ')}</p>
        {/if}
    </section>
{/if}

<style>
    .dividends {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 10px 14px 12px;
        color: var(--wc-ink);
        font-size: 14px;
    }

    .head {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 12px;
        align-items: center;
    }

    .title {
        font-size: 17px;
        font-weight: 650;
    }

    .reached {
        color: var(--wc-muted);
    }

    .continue {
        min-height: 38px;
        margin-left: auto;
        padding: 0 18px;
        border-radius: var(--wc-radius);
        background: var(--wc-ink);
        color: var(--wc-panel);
        font-size: 15px;
        font-weight: 650;
    }

    .continue:hover {
        background: var(--wc-ink-strong);
    }

    /* What each railroad paid a share, in one row. */
    .rates {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 18px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .rates li {
        display: inline-flex;
        gap: 6px;
        align-items: baseline;
        font-variant-numeric: tabular-nums;
    }

    .per {
        color: var(--wc-muted);
        font-size: 13px;
    }

    /* Each player's payout: the seat, what each railroad paid them, and their total at the
       right, over a hairline each. */
    .payouts {
        margin: 0;
        padding: 0;
        border-top: 1px solid var(--wc-line);
        list-style: none;
    }

    .payouts li {
        display: grid;
        grid-template-columns: minmax(0, 9em) minmax(0, 1fr) auto;
        gap: 12px;
        align-items: center;
        min-height: 30px;
        border-bottom: 1px solid var(--wc-line);
    }

    .payouts li :global(.seat-name) {
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .parts {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
        color: var(--wc-ink-soft);
        font-variant-numeric: tabular-nums;
    }

    .part {
        white-space: nowrap;
    }

    .total {
        font-size: 16px;
        font-variant-numeric: tabular-nums;
    }

    .none,
    .notes {
        margin: 0;
        color: var(--wc-muted);
        font-size: 13px;
    }

    @media (max-width: 639px) {
        .dividends {
            gap: 6px;
            padding: 8px 10px 10px;
        }

        .title {
            font-size: 15px;
        }

        .continue {
            min-height: 34px;
            padding: 0 14px;
            font-size: 14px;
        }

        .payouts li {
            grid-template-columns: minmax(0, 1fr) auto;
            gap: 2px 8px;
            padding: 4px 0;
        }

        .parts {
            grid-row: 2;
            grid-column: 1 / -1;
            font-size: 13px;
        }
    }
</style>
