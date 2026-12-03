<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { auctionTerms } from '$lib/utils/auction.js'
    import { railroadDefinition } from '$lib/utils/railroads.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'
    import BidStepper from './BidStepper.svelte'
    import BigShareCertificate from './BigShareCertificate.svelte'
    import SeatName from './SeatName.svelte'

    const gameSession = getGameSession()

    const view = $derived(gameSession.auctionView)
    const terms = $derived(view ? auctionTerms(view) : undefined)
    const cash = $derived(
        gameSession.myPlayerId
            ? gameSession.gameState.getPlayerState(gameSession.myPlayerId).cash
            : 0
    )
    const myBid = $derived(
        gameSession.bidding && view !== undefined && view.currentBidderId === gameSession.myPlayerId
    )
</script>

<!-- A compact strip: the certificate, the bidder's stepper, Bid and Pass, then the bids, packed
     from the left on one line; the terms and what comes up next on a second line. On a phone the
     bids keep their own row above the stepper. -->
{#if view && terms}
    <div class="auction">
        <div class="line">
            <BigShareCertificate railroadId={view.railroadId} />
            {#if myBid}
                <div class="controls">
                    <BidStepper
                        minimum={view.smallestBid}
                        maximum={cash}
                        disabled={!gameSession.canAct}
                        onbid={(amount) => gameSession.placeBid(amount)}
                    />
                    <button
                        type="button"
                        class="pass"
                        disabled={!gameSession.canAct}
                        onclick={() => gameSession.passBid()}>Pass</button
                    >
                </div>
            {/if}
            <div class="seats" class:crowded={view.seats.length > 4}>
                {#each view.seats as seat (seat.playerId)}
                    {@const current = seat.playerId === view.currentBidderId}
                    <div
                        class="seat"
                        class:current
                        class:passed={seat.passed}
                        aria-current={current ? 'true' : undefined}
                        style:--seat={gameSession.colors.getPlayerUiColor(seat.playerId)}
                    >
                        <span class="name">{gameSession.getPlayerName(seat.playerId)}</span>
                        <b class="amount"
                            >{seat.passed
                                ? 'passed'
                                : seat.bid !== undefined
                                  ? `$${seat.bid}`
                                  : current
                                    ? '?'
                                    : '—'}</b
                        >
                    </div>
                {/each}
            </div>
        </div>
        <div class="second">
            <span class="terms">
                {#if 'openerId' in terms && terms.openerId}
                    Opened by <SeatName playerId={terms.openerId} /> ·
                {/if}
                {#if 'sellerId' in terms && terms.sellerId}
                    Offered by <SeatName playerId={terms.sellerId} /> ·
                {/if}
                Minimum bid ${terms.minimum}
            </span>
            {#if view.upcomingOfferings.length > 0}
                <span class="upcoming">
                    <span class="label">Up next</span>
                    {#each view.upcomingOfferings as railroadId (railroadId)}
                        <span
                            class="small-cert"
                            style:background={RAILROAD_STYLE[railroadId].fill}
                            style:color={RAILROAD_STYLE[railroadId].text}
                            >{railroadDefinition(railroadId).shortName}</span
                        >
                    {/each}
                </span>
            {/if}
        </div>
    </div>
{/if}

<style>
    .auction {
        display: flex;
        flex-direction: column;
        gap: 5px;
    }

    /* Clear of the counter strip at the top right. */
    .line {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        padding-right: 144px;
    }

    .seats {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }

    .seat {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: 72px;
        height: 44px;
        border: 2px solid var(--pr-slate);
        border-top: 5px solid var(--seat);
        border-radius: 7px;
        background: var(--pr-chit);
        line-height: 1.05;
    }

    /* The bidder to act wears the lit navy ring. */
    .seat.current {
        border-color: var(--pr-lit);
        border-top-color: var(--seat);
        box-shadow: 0 0 0 2px var(--pr-lit);
    }

    .name {
        max-width: 100%;
        overflow: hidden;
        padding: 0 3px;
        font-size: 12.5px;
        font-weight: 700;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .amount {
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 17px;
        font-weight: 700;
    }

    /* Dimmed by colour, not opacity, so no group is drawn offscreen. */
    .seat.passed {
        border-color: var(--pr-line);
        border-top-color: var(--seat);
        color: var(--pr-muted);
    }

    .seat.passed .amount {
        font-family: 'Prairie Baskerville', Georgia, serif;
        font-size: 12px;
        font-style: italic;
    }

    .controls {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
    }

    .pass {
        min-height: 34px;
        border: 2px solid var(--pr-lit);
        border-radius: 17px;
        padding: 0 16px;
        background: transparent;
        color: var(--pr-lit);
        font-size: 14.5px;
        font-weight: 700;
    }

    /* While a save is in flight. */
    .pass:disabled {
        border-color: var(--pr-line);
        color: var(--pr-grid);
        cursor: default;
    }

    .second {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 14px;
        color: var(--pr-muted);
        font-size: 12.5px;
        font-style: italic;
    }

    .upcoming {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px;
    }

    .small-cert {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 34px;
        height: 17px;
        border: 1px solid var(--pr-frame);
        border-radius: 3px;
        padding: 0 4px;
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 11px;
        font-style: normal;
        font-weight: 700;
    }

    /* Five bids still fit one line beside the stepper and Pass at 1280. */
    @media (min-width: 640px) {
        .seats.crowded {
            gap: 5px;
        }

        .seats.crowded .seat {
            width: 60px;
        }
    }

    @media (max-width: 639px) {
        .line {
            padding-right: 0;
            gap: 8px;
        }

        /* The bids keep their own row, above the stepper, as before. */
        .seats {
            flex-basis: 100%;
            order: 1;
        }

        .controls {
            order: 2;
        }

        .seat {
            width: 70px;
        }
    }
</style>
