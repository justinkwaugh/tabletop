<script lang="ts">
    import { AuctionKind } from '@tabletop/prairie-railroads'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { auctionTerms } from '$lib/utils/auction.js'
    import { railroadDefinition } from '$lib/utils/railroads.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'
    import BidStepper from './BidStepper.svelte'
    import BigShareCertificate from './BigShareCertificate.svelte'
    import SeatName from './SeatName.svelte'
    import Stamp from './Stamp.svelte'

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

{#if view && terms}
    <div class="auction">
        <div class="table">
            <span class="heading"
                >{view.kind === AuctionKind.InitialOffering
                    ? 'Initial offering'
                    : 'Offer Stock'}</span
            >
            <BigShareCertificate railroadId={view.railroadId} />
            <div class="seats">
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
                        <span class="amount"
                            >{seat.bid !== undefined ? `$${seat.bid}` : current ? '?' : '—'}</span
                        >
                        {#if seat.passed}
                            <span class="stamp"><Stamp label="Passed" /></span>
                        {/if}
                    </div>
                {/each}
            </div>
        </div>
        <div class="terms">
            {#if 'openerId' in terms && terms.openerId}
                Opened by <SeatName playerId={terms.openerId} /> ·
            {/if}
            {#if 'sellerId' in terms && terms.sellerId}
                Offered by <SeatName playerId={terms.sellerId} /> ·
            {/if}
            Minimum bid ${terms.minimum}
        </div>
        {#if view.upcomingOfferings.length > 0}
            <div class="upcoming">
                <span class="label">Up next</span>
                {#each view.upcomingOfferings as railroadId (railroadId)}
                    <span
                        class="small-cert"
                        style:background={RAILROAD_STYLE[railroadId].fill}
                        style:color={RAILROAD_STYLE[railroadId].text}
                        >{railroadDefinition(railroadId).shortName}</span
                    >
                {/each}
            </div>
        {/if}
        {#if myBid}
            <div class="controls">
                <BidStepper
                    minimum={view.smallestBid}
                    maximum={cash}
                    onbid={(amount) => gameSession.placeBid(amount)}
                />
                <button type="button" class="pass" onclick={() => gameSession.passBid()}
                    >Pass</button
                >
            </div>
        {/if}
    </div>
{/if}

<style>
    .auction {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .table {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 12px 16px;
        padding-right: 160px;
    }

    .heading {
        color: var(--pr-muted);
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        writing-mode: vertical-rl;
        transform: rotate(180deg);
    }

    .seats {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }

    .seat {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: 84px;
        height: 62px;
        border: 1.5px solid var(--pr-line);
        border-top: 6px solid var(--seat);
        border-radius: 6px;
        background: var(--pr-panel);
    }

    /* The bidder to act lifts, outlined in gold. */
    .seat.current {
        border: 2.5px solid var(--pr-gold);
        border-top: 6px solid var(--seat);
        transform: translateY(-5px);
        box-shadow: 0 4px 0 var(--pr-gold-fill);
    }

    .name {
        font-weight: 700;
    }

    .amount {
        font-size: 18px;
        font-weight: 700;
    }

    .seat.passed .name,
    .seat.passed .amount {
        color: var(--pr-grid);
    }

    .stamp {
        position: absolute;
        top: 34px;
        left: 8px;
        background: var(--pr-panel);
    }

    .terms {
        color: var(--pr-ink-soft);
        font-size: 13px;
    }

    .upcoming {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
    }

    .label {
        margin-right: 4px;
        color: var(--pr-muted);
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }

    .small-cert {
        display: inline-block;
        width: 46px;
        height: 24px;
        outline: 1px solid var(--pr-ink-soft);
        border: 2px solid var(--pr-panel);
        font-size: 11px;
        font-weight: 800;
        line-height: 20px;
        text-align: center;
    }

    .controls {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
    }

    .pass {
        min-height: 36px;
        border: 1.6px solid var(--pr-ink);
        border-radius: 7px;
        padding: 6px 12px;
        background: var(--pr-panel);
        color: var(--pr-ink);
        font-weight: 600;
    }

    @media (max-width: 639px) {
        .table {
            padding-right: 0;
            gap: 8px;
        }

        .heading {
            display: none;
        }

        .seats {
            flex-basis: 100%;
            gap: 6px;
        }

        .seat,
        .seat.current {
            width: 70px;
            height: 54px;
        }
    }
</style>
