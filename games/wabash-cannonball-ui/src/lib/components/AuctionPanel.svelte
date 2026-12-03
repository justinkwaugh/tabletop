<script lang="ts">
    import { ShareAuctionKind } from '@tabletop/wabash-cannonball'
    import type { AuctionView } from '$lib/model/session.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { affordable } from '$lib/utils/bidding.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'
    import { wideTable } from '$lib/utils/tableLayout.svelte.js'
    import BidStepper from './BidStepper.svelte'
    import RailroadBadge from './RailroadBadge.svelte'
    import ShareCertificate from './ShareCertificate.svelte'

    let { auction }: { auction: AuctionView } = $props()

    const gameSession = getGameSession()

    const KIND_LABELS: Record<ShareAuctionKind, string> = {
        [ShareAuctionKind.Initial]: 'Initial auction',
        [ShareAuctionKind.Capitalization]: 'Capitalization',
        [ShareAuctionKind.Wabash]: 'Wabash opens'
    }

    const style = $derived(RAILROAD_STYLE[auction.railroadId])

    // The auction's kind, then on a desktop frame "one share" and who opened it; a phone's band
    // keeps the kind alone, so the band and the high bid share one line.
    const terms = $derived.by(() => {
        const kind = KIND_LABELS[auction.kind]
        if (!wideTable.current) return kind
        const opener = auction.openerId
            ? ` · opened by ${gameSession.getPlayerName(auction.openerId)}`
            : ''
        return `${kind} · one share${opener}`
    })
    const range = $derived(gameSession.bidRange)

    type Seat = AuctionView['seats'][number]

    // The bid state a chip shows: a short "pass" once passed, so six chips keep one row.
    function bidText(seat: Seat): string {
        if (seat.passed) return 'pass'
        if (seat.bid !== undefined) return `$${seat.bid}`
        return seat.playerId === auction.currentBidderId ? '?' : '—'
    }

    // A chip shows only the seat's circle and its bid state, so its name says whose it is and
    // where they stand: "Rhys, to bid", "Dana, passed", "Tovah, $7" or "Ann, no bid".
    function chipName(seat: Seat): string {
        const name = gameSession.getPlayerName(seat.playerId)
        if (seat.passed) return `${name}, passed`
        if (seat.playerId === auction.currentBidderId) return `${name}, to bid`
        return `${name}, ${seat.bid === undefined ? 'no bid' : `$${seat.bid}`}`
    }
</script>

<div class="auction">
    <!-- The share on the block, drawn: decorative, since the band names the railroad. -->
    <div class="certificate-holder" aria-hidden="true">
        <ShareCertificate railroadId={auction.railroadId} />
    </div>
    <div class="band" style:background={style.fill} style:color={style.text}>
        <b class="railroad">{style.short}</b>
        <span class="kicker">{terms}</span>
        {#if auction.upNext.length > 0}
            <span class="up-next">
                <span class="kicker">Up next</span>
                {#each auction.upNext as railroadId (railroadId)}
                    <RailroadBadge {railroadId} />
                {/each}
            </span>
        {/if}
        {#if auction.high}
            {@const high = auction.high}
            {#if wideTable.current}
                <span class="high">
                    high <b>${high.amount}</b>
                    {gameSession.getPlayerName(high.playerId)}
                </span>
            {:else}
                <!-- A phone shows the high bidder's seat circle where a frame shows the name, so a
                     long name never wraps the band; the name stays in the accessible name. -->
                <span
                    class="high"
                    role="img"
                    aria-label={`High bid $${high.amount}, ${gameSession.getPlayerName(high.playerId)}`}
                >
                    high <b>${high.amount}</b>
                    <span
                        class="token"
                        style:background={gameSession.colors.getPlayerBgColorValue(high.playerId)}
                        style:color={gameSession.colors.getPlayerTextColorValue(high.playerId)}
                        >{gameSession.playerInitial(high.playerId)}</span
                    >
                </span>
            {/if}
        {/if}
    </div>
    <div class="row">
        {#if gameSession.bidding && range}
            <div class="controls">
                {#if affordable(range)}
                    <BidStepper
                        {range}
                        disabled={!gameSession.canAct}
                        onbid={(amount) => gameSession.placeBid(amount)}
                    />
                {/if}
                <button
                    type="button"
                    class="pass"
                    disabled={!gameSession.canAct}
                    onclick={() => gameSession.passBid()}>Pass</button
                >
            </div>
        {/if}
        <div class="tokens">
            {#each auction.seats as seat (seat.playerId)}
                <div
                    class="seat"
                    class:to-act={seat.playerId === auction.currentBidderId}
                    class:passed={seat.passed}
                    role="img"
                    aria-label={chipName(seat)}
                >
                    <span
                        class="token"
                        style:background={seat.passed
                            ? undefined
                            : gameSession.colors.getPlayerBgColorValue(seat.playerId)}
                        style:color={seat.passed
                            ? undefined
                            : gameSession.colors.getPlayerTextColorValue(seat.playerId)}
                        >{gameSession.playerInitial(seat.playerId)}</span
                    >
                    <span class="bid">{bidText(seat)}</span>
                </div>
            {/each}
        </div>
    </div>
</div>

<style>
    /* The share certificate at the box's left, tilted, the band and the bids to its right. */
    .auction {
        position: relative;
        padding-left: 112px;
    }

    .certificate-holder {
        position: absolute;
        top: 50%;
        left: 4px;
        width: 100px;
        height: 67px;
        transform: translateY(-50%) rotate(-2deg);
        box-shadow: 1px 2px 3px var(--wc-shadow);
    }

    /* The band in the railroad's colour: the railroad, the auction's kind and terms, the high bid. */
    .band {
        display: flex;
        flex-wrap: wrap;
        gap: 2px 10px;
        align-items: baseline;
        padding: 6px 14px;
    }

    .railroad {
        font-family: var(--wc-font-display);
        font-size: 17px;
        font-weight: 700;
        letter-spacing: 0.04em;
    }

    .kicker {
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.1em;
        text-transform: uppercase;
    }

    .up-next {
        display: inline-flex;
        gap: 5px;
        align-items: baseline;
    }

    .high {
        margin-left: auto;
        font-size: 12.5px;
    }

    .high b {
        font-family: var(--wc-font-display);
        font-size: 14px;
    }

    /* One row: the bid controls first, Pass last among them, then the seats' tokens. */
    .row {
        display: flex;
        gap: 8px 12px;
        align-items: center;
        padding: 8px 12px;
    }

    .tokens {
        display: flex;
        flex: 1 1 auto;
        flex-wrap: wrap;
        gap: 6px;
        min-width: 0;
    }

    /* A seat: a round token in the seat's colour with the initial, then the bid state. */
    .seat {
        display: inline-flex;
        flex: none;
        gap: 6px;
        align-items: center;
        padding: 2px 10px 2px 2px;
        border-radius: 999px;
        background: var(--wc-pill);
    }

    .seat.to-act {
        background: var(--wc-gold-fill);
        box-shadow: inset 0 0 0 2px var(--wc-gold);
    }

    .seat.passed {
        background: var(--wc-panel);
        box-shadow: inset 0 0 0 1px var(--wc-line);
        color: var(--wc-muted);
    }

    .token {
        display: grid;
        flex: none;
        place-items: center;
        width: 24px;
        height: 24px;
        border-radius: 50%;
        font-family: var(--wc-font-display);
        font-size: 12px;
        font-weight: 700;
    }

    .passed .token {
        background: var(--wc-muted);
        color: var(--wc-panel);
    }

    .bid {
        font-family: var(--wc-font-display);
        font-size: 14px;
        font-weight: 700;
        white-space: nowrap;
    }

    .passed .bid {
        font-family: var(--wc-font-text);
        font-size: 12px;
        font-weight: 400;
    }

    .controls {
        display: flex;
        flex: none;
        gap: 6px;
        align-items: center;
    }

    .pass {
        min-height: 38px;
        padding: 0 16px;
        border: 1.5px solid var(--wc-rule);
        border-radius: 2px;
        background: var(--wc-panel);
        color: var(--wc-ink);
        font-weight: 700;
    }

    /* While a save is in flight. */
    .pass:disabled {
        border-color: var(--wc-line);
        color: var(--wc-disabled);
        cursor: default;
    }

    /* Phones: the band across the top; the certificate, drawn at 60 × 40, at the left of the
       tokens, which run in rows as they fit; then the controls on one row under both. The
       smaller certificate and the tighter padding give the map their room. */
    @media (max-width: 639px) {
        .auction {
            display: grid;
            grid-template-columns: 4px 60px minmax(0, 1fr);
            padding-left: 0;
        }

        .band {
            grid-column: 1 / -1;
            padding: 6px 10px;
        }

        /* The high bid, then the bidder's seat circle as the chips draw it, centred on the band's
           line. At 22 px the circle is as tall as the Up next badges and shorter than the
           railroad's line, so a bid never makes the band taller. */
        .high {
            display: inline-flex;
            gap: 5px;
            align-items: center;
            align-self: center;
        }

        .high .token {
            width: 22px;
            height: 22px;
            font-size: 11px;
        }

        .certificate-holder {
            position: static;
            grid-row: 2;
            grid-column: 2;
            align-self: center;
            width: 60px;
            height: 40px;
            margin: 6px 0;
            transform: rotate(-2deg);
        }

        .row {
            display: contents;
        }

        .tokens {
            grid-row: 2;
            grid-column: 3;
            gap: 4px;
            align-content: center;
            padding: 6px 8px 0;
        }

        .seat {
            gap: 4px;
            padding-right: 8px;
        }

        .controls {
            grid-row: 3;
            grid-column: 1 / -1;
            gap: 5px;
            padding: 6px 8px 8px;
        }

        .pass {
            padding: 0 10px;
        }
    }
</style>
