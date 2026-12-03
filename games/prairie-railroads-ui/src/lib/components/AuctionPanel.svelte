<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { auctionTerms, highBid } from '$lib/utils/auction.js'
    import { railroadDefinition } from '$lib/utils/railroads.js'
    import { certificateShown } from '$lib/utils/tableLayout.svelte.js'
    import ActionBand from './ActionBand.svelte'
    import BidStepper from './BidStepper.svelte'
    import ShareCertificate from './ShareCertificate.svelte'

    const gameSession = getGameSession()

    const view = $derived(gameSession.auctionView)
    const high = $derived(view ? highBid(view.seats) : undefined)
    // "one share · opened by Ann · minimum bid $1"; once a bid is in, the high bid replaces the
    // minimum.
    const terms = $derived.by(() => {
        if (!view) return ''
        const known = auctionTerms(view)
        const parts = ['one share']
        if ('openerId' in known && known.openerId) {
            parts.push(`opened by ${gameSession.getPlayerName(known.openerId)}`)
        }
        if ('sellerId' in known && known.sellerId) {
            parts.push(`offered by ${gameSession.getPlayerName(known.sellerId)}`)
        }
        if (!high) parts.push(`minimum bid $${known.minimum}`)
        return parts.join(' · ')
    })
    const cash = $derived(
        gameSession.myPlayerId
            ? gameSession.gameState.getPlayerState(gameSession.myPlayerId).cash
            : 0
    )
    const myBid = $derived(
        gameSession.bidding && view !== undefined && view.currentBidderId === gameSession.myPlayerId
    )
</script>

<!-- One band in the railroad's colour, then one row: the certificate, the bidder's stepper, Bid
     and Pass, then a round token per seat in bidding order, packed from the left. On a phone the
     tokens sit two by two above the stepper, and the certificate is not drawn. -->
{#if view}
    <div class="auction">
        <ActionBand railroadId={view.railroadId}>
            <b class="short">{railroadDefinition(view.railroadId).shortName}</b>
            <span class="terms">{terms}</span>
            {#snippet end()}
                {#if high}
                    <span class="high"
                        >high <b>${high.bid}</b> {gameSession.getPlayerName(high.playerId)}</span
                    >
                {/if}
            {/snippet}
        </ActionBand>
        <div class="row">
            {#if certificateShown.current}
                <!-- The share on the block, drawn: decorative, since the band names it. -->
                <div class="cert" aria-hidden="true">
                    <ShareCertificate railroadId={view.railroadId} />
                </div>
            {/if}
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
                    {@const name = gameSession.getPlayerName(seat.playerId)}
                    <div
                        class="seat"
                        class:current
                        class:passed={seat.passed}
                        aria-current={current ? 'true' : undefined}
                    >
                        <span
                            class="initial"
                            aria-hidden="true"
                            style:background={gameSession.colors.getPlayerUiColor(seat.playerId)}
                            style:color={gameSession.colors.getPlayerTextColorValue(seat.playerId)}
                            >{name.slice(0, 1)}</span
                        >
                        <span class="name">{name}</span>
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
    </div>
{/if}

<style>
    .row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 10px;
        padding: 8px 8px 5px;
    }

    /* The share on the block, a little crooked, with a shadow of its own (a box-shadow, so no
       filter is drawn). */
    .cert {
        flex: none;
        width: 100px;
        height: 67px;
        margin: 3px 0 3px 2px;
        transform: rotate(-2deg);
        box-shadow: 1px 2px 3px color-mix(in srgb, var(--pr-ink) 40%, transparent);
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

    .seats {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
    }

    /* A round token: the seat's initial in its colour, the name and the bid. */
    .seat {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        height: 30px;
        box-sizing: border-box;
        border: 1.5px solid transparent;
        border-radius: 16px;
        padding: 0 10px 0 2px;
        background: var(--pr-pill);
        white-space: nowrap;
    }

    .initial {
        display: inline-flex;
        flex: none;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        border-radius: 50%;
        box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--pr-ink) 45%, transparent);
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 13px;
        font-weight: 700;
    }

    .name {
        overflow: hidden;
        font-size: 13.5px;
        font-weight: 700;
        text-overflow: ellipsis;
    }

    .amount {
        font-family: 'Prairie Alegreya', Georgia, serif;
        font-size: 15px;
        font-weight: 700;
    }

    /* The seat to bid wears the wheat ring. */
    .seat.current {
        border-color: var(--pr-grown-ring);
        box-shadow: 0 0 0 1.5px var(--pr-grown-ring);
        background: var(--pr-chit);
    }

    /* Dimmed by colour, not opacity, so no group is drawn offscreen. */
    .seat.passed {
        border-color: var(--pr-muted);
        background: transparent;
        color: var(--pr-muted);
    }

    .seat.passed .amount {
        font-family: 'Prairie Baskerville', Georgia, serif;
        font-size: 12.5px;
        font-style: italic;
        font-weight: 400;
    }

    /* Five tokens still fit the row beside the stepper and Pass at 1280. */
    @media (min-width: 640px) {
        .seats.crowded {
            gap: 4px;
        }

        .seats.crowded .seat {
            gap: 3px;
            padding-right: 7px;
        }

        .seats.crowded .initial {
            width: 22px;
            height: 22px;
        }

        .seats.crowded .name {
            max-width: 48px;
        }
    }

    @media (max-width: 639px) {
        .row {
            gap: 6px 8px;
            padding: 7px 4px 4px;
        }

        /* The tokens keep their own rows, two by two, above the stepper. */
        .seats {
            display: grid;
            flex-basis: 100%;
            grid-template-columns: 1fr 1fr;
            order: 1;
        }

        .controls {
            order: 2;
        }
    }
</style>
