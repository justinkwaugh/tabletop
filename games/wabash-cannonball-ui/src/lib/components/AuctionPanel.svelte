<script lang="ts">
    import { ShareAuctionKind } from '@tabletop/wabash-cannonball'
    import type { AuctionView } from '$lib/model/session.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { affordable } from '$lib/utils/bidding.js'
    import BidStepper from './BidStepper.svelte'
    import RailroadBadge from './RailroadBadge.svelte'
    import SeatName from './SeatName.svelte'
    import ShareCertificate from './ShareCertificate.svelte'

    let { auction }: { auction: AuctionView } = $props()

    const gameSession = getGameSession()

    const KIND_LABELS: Record<ShareAuctionKind, string> = {
        [ShareAuctionKind.Initial]: 'Initial auction',
        [ShareAuctionKind.Capitalization]: 'Capitalization',
        [ShareAuctionKind.Wabash]: 'Wabash opens'
    }

    const range = $derived(gameSession.bidRange)
</script>

<div class="auction">
    <span class="kind">{KIND_LABELS[auction.kind]}</span>
    <div class="share">
        <ShareCertificate railroadId={auction.railroadId} />
    </div>
    <div class="body">
        <div class="seats">
            {#each auction.seats as seat (seat.playerId)}
                {@const toAct = seat.playerId === auction.currentBidderId}
                <div
                    class="seat"
                    class:to-act={toAct}
                    class:passed={seat.passed}
                    style:--seat={gameSession.colors.getPlayerUiColor(seat.playerId)}
                >
                    <span class="name">{gameSession.getPlayerName(seat.playerId)}</span>
                    <span class="bid">
                        {#if seat.bid !== undefined}
                            ${seat.bid}
                        {:else if toAct}
                            ?
                        {:else}
                            —
                        {/if}
                    </span>
                    {#if seat.passed}
                        <span class="stamp">Passed</span>
                    {/if}
                </div>
            {/each}
        </div>
        <div class="terms">
            {#if auction.openerId}
                <span>Opened by <SeatName playerId={auction.openerId} /> ·</span>
            {/if}
            <span>Minimum bid ${auction.minimum}</span>
            {#if auction.upNext.length > 0}
                <span class="up-next">
                    <span class="label">Up next</span>
                    {#each auction.upNext as railroadId (railroadId)}
                        <RailroadBadge {railroadId} />
                    {/each}
                </span>
            {/if}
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
    .auction {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        align-items: flex-start;
        padding: 10px 14px 12px;
    }

    .kind {
        align-self: center;
        color: var(--wc-muted);
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        writing-mode: vertical-rl;
        transform: rotate(180deg);
    }

    .body {
        display: flex;
        flex: 1;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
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
        min-width: 76px;
        max-width: 100%;
        padding: 4px 10px 6px;
        border: 1.5px solid var(--wc-line);
        border-top: 5px solid var(--seat);
        border-radius: 6px;
        background: var(--wc-panel);
    }

    .seat.to-act {
        border: 2.5px solid var(--wc-gold);
        border-top: 5px solid var(--seat);
        transform: translateY(-3px);
    }

    .seat.passed {
        color: var(--wc-disabled);
    }

    /* A long name stays on one line inside the chip, clipped with an ellipsis; its text is whole. */
    .name {
        max-width: 100%;
        overflow: hidden;
        font-size: 14px;
        font-weight: 700;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .bid {
        font-size: 17px;
        font-weight: 800;
    }

    .stamp {
        position: absolute;
        bottom: 4px;
        padding: 0 4px;
        border: 2px solid var(--wc-stamp);
        border-radius: 2px;
        background: var(--wc-panel);
        color: var(--wc-stamp);
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        transform: rotate(-8deg);
    }

    .terms {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 10px;
        align-items: center;
        color: var(--wc-ink-soft);
        font-size: 13px;
    }

    .up-next {
        display: inline-flex;
        gap: 5px;
        align-items: center;
    }

    .label {
        color: var(--wc-muted);
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }

    .controls {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
    }

    .pass {
        min-height: 38px;
        padding: 0 16px;
        border: 1.5px solid var(--wc-ink);
        border-radius: 8px;
        background: var(--wc-panel);
        color: var(--wc-ink);
        font-weight: 700;
    }

    /* While a save is in flight. */
    .pass:disabled {
        color: var(--wc-disabled);
        cursor: default;
    }

    @media (max-width: 639px) {
        .auction {
            flex-direction: column;
            padding: 8px 10px 10px;
        }

        .kind {
            align-self: flex-start;
            writing-mode: horizontal-tb;
            transform: none;
        }

        .body {
            width: 100%;
        }

        .seat {
            min-width: 0;
            flex: 1 1 22%;
        }
    }
</style>
