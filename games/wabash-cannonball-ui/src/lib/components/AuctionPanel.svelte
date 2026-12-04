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

    // The auction's kind and who offered the share. The Actions already mark a Capitalization, so
    // its band names only who offered the share; a phone's band keeps at most the kind.
    const terms = $derived.by(() => {
        const kind = KIND_LABELS[auction.kind]
        // A phone's band is one line: the kind only when nothing is up next.
        if (!wideTable.current) {
            return auction.kind === ShareAuctionKind.Capitalization || auction.upNext.length > 0
                ? ''
                : kind
        }
        const terms = auction.kind === ShareAuctionKind.Capitalization ? [] : [kind]
        if (auction.openerId) {
            terms.push(`offered by ${gameSession.getPlayerName(auction.openerId)}`)
        }
        return terms.join(' · ')
    })
    const range = $derived(gameSession.bidRange)

    type Seat = AuctionView['seats'][number]

    // A chip's accessible name says whose it is and where they stand, which the chip shows by
    // colour: "Rhys, to bid, no bid", "Dana, passed", "Tovah, high bid $7" or "Ann, $5".
    function chipName(seat: Seat): string {
        const name = gameSession.getPlayerName(seat.playerId)
        if (seat.passed) return `${name}, passed`
        const bid =
            seat.bid === undefined
                ? 'no bid'
                : auction.high?.playerId === seat.playerId
                  ? `high bid $${seat.bid}`
                  : `$${seat.bid}`
        return seat.playerId === auction.currentBidderId
            ? `${name}, to bid, ${bid}`
            : `${name}, ${bid}`
    }
</script>

<div class="auction">
    <!-- The share on the block, drawn: decorative, since the band names the railroad. -->
    <div class="certificate-holder" aria-hidden="true">
        <ShareCertificate railroadId={auction.railroadId} />
    </div>
    <div class="band" style:background={style.fill} style:color={style.text}>
        <b class="railroad">{style.short}</b>
        {#if terms}
            <span class="kicker terms" title={terms}>{terms}</span>
        {/if}
        {#if auction.upNext.length > 0}
            <span class="up-next">
                <span class="kicker">Up next</span>
                {#each auction.upNext as railroadId (railroadId)}
                    <RailroadBadge {railroadId} />
                {/each}
            </span>
        {/if}
    </div>
    <!-- The bidders, a compact named chip each, and the bid controls beside them
             (under them on a phone). -->
    <div class="desk">
        <div class="bidders">
            {#each auction.seats as seat (seat.playerId)}
                {@const toAct = seat.playerId === auction.currentBidderId}
                {@const high = auction.high?.playerId === seat.playerId}
                <div
                    class="bidder"
                    class:to-act={toAct}
                    class:passed={seat.passed}
                    class:leading={high}
                    style:--lead-fill={style.fill}
                    style:--lead-text={style.text}
                    role="img"
                    aria-label={chipName(seat)}
                    title={chipName(seat)}
                >
                    <span
                        class="dot"
                        style:background={gameSession.colors.getPlayerBgColorValue(seat.playerId)}
                    ></span>
                    <span class="who-name">{gameSession.getPlayerName(seat.playerId)}</span>
                    {#if seat.bid !== undefined && !seat.passed}
                        <span class="amount">${seat.bid}</span>
                    {/if}
                </div>
            {/each}
        </div>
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
        flex-wrap: nowrap;
        gap: 2px 10px;
        align-items: baseline;
        padding: 6px 14px;
        border-bottom-left-radius: var(--wc-radius);
    }

    .railroad {
        font-family: var(--wc-font-ui);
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

    /* The terms give way first, to "…", so a long name never wraps the band. */
    .terms {
        flex: 0 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .up-next {
        display: inline-flex;
        flex: none;
        gap: 5px;
        align-items: baseline;
    }

    /* The desktop body: the bidders' grid, then the controls at its right. */
    .desk {
        display: flex;
        flex-wrap: wrap;
        gap: 8px 14px;
        align-items: center;
        padding: 8px 12px;
    }

    /* The bidders: one chip each in an even grid, so any number of seats and any length of
       name keep a tidy block. A name runs to "…" where its chip is too narrow; the chip's
       accessible name and tooltip keep it whole. */
    .bidders {
        display: grid;
        flex: 1 1 360px;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 6px;
        min-width: 0;
    }

    /* A bidder: their seat's dot, their name and their bid, or how they stand. */
    /* A bidder: their seat's dot, their name and their bid. Whose turn it is to bid shows in
       the chip's gold edge, and a seat that passed is faded and struck through. */
    .bidder {
        display: flex;
        gap: 7px;
        align-items: center;
        min-width: 0;
        height: 32px;
        padding: 0 10px;
        border: 1px solid var(--wc-edge);
        border-radius: var(--wc-radius);
        background: var(--wc-button);
        font-size: 14px;
        font-weight: 500;
        white-space: nowrap;
    }

    .dot {
        flex: none;
        width: 9px;
        height: 9px;
        border-radius: 50%;
    }

    .who-name {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .amount {
        flex: none;
        font-variant-numeric: tabular-nums;
        font-weight: 700;
    }

    /* The high bidder's chip in the colour of the railroad on the block, like its band; the
       seat's dot keeps a ring in the chip's text colour. */
    .bidder.leading {
        border-color: var(--lead-fill);
        background: var(--lead-fill);
        color: var(--lead-text);
    }

    .bidder.leading .dot {
        box-shadow: 0 0 0 1.5px var(--lead-text);
    }

    /* The seat to bid: the gold of what is being decided. */
    .bidder.to-act {
        border: 2px solid var(--wc-gold);
        background: var(--wc-gold-fill);
    }

    .bidder.passed {
        border-color: transparent;
        background: transparent;
        color: var(--wc-muted);
    }

    .bidder.passed .who-name {
        text-decoration: line-through;
    }

    .bidder.passed .dot {
        opacity: 0.45;
    }

    .controls {
        display: flex;
        flex: none;
        gap: 6px;
        align-items: center;
    }

    .pass {
        min-height: 40px;
        padding: 0 18px;
        border: 1px solid var(--wc-edge);
        border-radius: var(--wc-radius);
        background: var(--wc-button);
        color: var(--wc-ink);
        font-size: 15px;
        font-weight: 600;
    }

    .pass:enabled:hover {
        border-color: var(--wc-ink);
    }

    /* While a save is in flight. */
    .pass:disabled {
        border-color: var(--wc-line);
        color: var(--wc-disabled);
        cursor: default;
    }

    /* Phones: the band across the top; the certificate, drawn at 60 × 40, at the left of the
       chips, which run in rows as they fit; then the controls on one row under both. */
    @media (max-width: 639px) {
        .auction {
            display: grid;
            grid-template-columns: 4px 60px minmax(0, 1fr);
            padding-left: 0;
        }

        .band {
            grid-column: 1 / -1;
            flex-wrap: nowrap;
            align-items: center;
            min-height: 36px;
            padding: 4px 10px;
            border-bottom-left-radius: 0;
        }

        .railroad {
            font-size: 15px;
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

        .desk {
            display: contents;
        }

        .bidders {
            grid-row: 2;
            grid-column: 3;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 4px;
            align-content: center;
            padding: 6px 6px 0;
        }

        .bidder {
            gap: 5px;
            height: 28px;
            padding: 0 8px;
            font-size: 13px;
        }

        .controls {
            grid-row: 3;
            grid-column: 1 / -1;
            justify-content: center;
            gap: 5px;
            padding: 6px 6px 6px;
        }

        .pass {
            min-height: 36px;
            padding: 0 12px;
        }
    }
</style>
