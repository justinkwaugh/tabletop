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

    function bidText(seat: AuctionView['seats'][number]): string {
        if (seat.passed) return 'passed'
        if (seat.bid !== undefined) return `$${seat.bid}`
        return seat.playerId === auction.currentBidderId ? '?' : '—'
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
            <span class="high">
                high <b>${auction.high.amount}</b>
                {gameSession.getPlayerName(auction.high.playerId)}
            </span>
        {/if}
    </div>
    <div class="row">
        <div class="tokens">
            {#each auction.seats as seat (seat.playerId)}
                <div
                    class="seat"
                    class:to-act={seat.playerId === auction.currentBidderId}
                    class:passed={seat.passed}
                >
                    <span
                        class="token"
                        aria-hidden="true"
                        style:background={seat.passed
                            ? undefined
                            : gameSession.colors.getPlayerBgColorValue(seat.playerId)}
                        style:color={seat.passed
                            ? undefined
                            : gameSession.colors.getPlayerTextColorValue(seat.playerId)}
                        >{gameSession.playerInitial(seat.playerId)}</span
                    >
                    <span class="name">{gameSession.getPlayerName(seat.playerId)}</span>
                    <span class="bid">{bidText(seat)}</span>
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

    /* The seats' tokens on the left, the bid controls on the right, in one row. */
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

    /* A seat: a round token in the seat's colour with the initial, then the name and the bid. */
    .seat {
        display: inline-flex;
        gap: 6px;
        align-items: center;
        min-width: 0;
        max-width: 100%;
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

    /* A long name stays on one line inside its token, clipped with an ellipsis; its text is whole. */
    .name {
        min-width: 0;
        overflow: hidden;
        font-size: 13px;
        font-weight: 700;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .bid {
        flex: none;
        font-family: var(--wc-font-display);
        font-size: 14px;
        font-weight: 700;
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
        margin-left: auto;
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

    /* Phones: the band across the top; the certificate at the left of the tokens, two by two;
       then the controls on one row under both. */
    @media (max-width: 639px) {
        .auction {
            display: grid;
            grid-template-columns: 4px 100px minmax(0, 1fr);
            padding-left: 0;
        }

        .band {
            grid-column: 1 / -1;
            padding: 6px 10px;
        }

        .certificate-holder {
            position: static;
            grid-row: 2;
            grid-column: 2;
            align-self: center;
            margin: 6px 0;
            transform: rotate(-2deg);
        }

        .row {
            display: contents;
        }

        .tokens {
            display: grid;
            grid-row: 2;
            grid-column: 3;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 4px;
            align-content: center;
            padding: 8px 8px 0;
        }

        .seat {
            padding-right: 9px;
        }

        .bid {
            margin-left: auto;
        }

        .controls {
            grid-row: 3;
            grid-column: 1 / -1;
            gap: 5px;
            margin-left: 0;
            padding: 8px;
        }

        .pass {
            padding: 0 10px;
        }
    }
</style>
