<script lang="ts">
    import { MachineState, partnerSuit, sameBid, suitOf, type ContractBid } from '@tabletop/vira'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { bidList, cellTitle, spanOf, type BidListRow } from '$lib/utils/bidTable.js'
    import { contractTerms } from '$lib/utils/contractSummary.js'
    import SuitIcon from './SuitIcon.svelte'

    // The bid menu on a phone: one row per contract with a bid open to the player, lowest first,
    // so it reads as the printed table does, each with its own bid buttons, large enough to tap. A
    // tap on a contract's name unfolds its terms; a tap on a bid picks it or bids, as To bid says.
    const gameSession = getGameSession()
    const game = $derived(gameSession.gameState)
    const rows = $derived(bidList({ tringel: game.tringel }, gameSession.tableBids))
    const preference = $derived(suitOf(game.preferenceCard))
    const high = $derived(game.auction.high)
    const upgrading = $derived(game.machineState === MachineState.Upgrading)
    let unfolded: BidListRow['contract'] | undefined = $state()

    function isOpen(bid: ContractBid): boolean {
        return gameSession.tableBids.some((offered) => sameBid(offered, bid))
    }

    function isPicked(bid: ContractBid): boolean {
        return gameSession.pickedBid !== undefined && sameBid(gameSession.pickedBid, bid)
    }

    function isHigh(bid: ContractBid): boolean {
        return high !== undefined && sameBid(high.bid, bid)
    }
</script>

<div class="list">
    <div class="head" aria-hidden="true">
        <span></span><span></span>
        <span>Plain</span>
        <span class="signs"
            ><SuitIcon suit={preference} /><SuitIcon suit={partnerSuit(preference)} /></span
        >
        <span class="signs"><SuitIcon suit={preference} /></span>
    </div>
    <ul>
        {#each rows as row (row.contract)}
            <li class:unfolded={unfolded === row.contract}>
                <div class="line">
                    <span class="rank">{row.rank}</span>
                    <button
                        type="button"
                        class="name"
                        aria-expanded={unfolded === row.contract}
                        onclick={() =>
                            (unfolded = unfolded === row.contract ? undefined : row.contract)}
                    >
                        {row.fullName}
                        <span class="group">{row.group}</span>
                    </button>
                    {#each row.cells as cell (cell.bid.colour ?? 'one')}
                        {@const pinnar = cell.turnedPinnar ?? [cell.pinnar]}
                        {@const span = spanOf(row) === 1 ? 3 : pinnar.length}
                        <button
                            type="button"
                            class="bid"
                            class:picked={isPicked(cell.bid)}
                            class:hold={isHigh(cell.bid)}
                            style:grid-column="span {span}"
                            disabled={!isOpen(cell.bid)}
                            aria-label="{isHigh(cell.bid)
                                ? upgrading
                                    ? 'Keep. '
                                    : 'Hold. '
                                : ''}{cellTitle(row, cell)}"
                            onclick={() => gameSession.pickOrBid(cell.bid)}
                            >{#each pinnar as value, index (index)}<span class="amount"
                                    >{value}</span
                                >{/each}</button
                        >
                    {/each}
                </div>
                {#if unfolded === row.contract}
                    <div class="terms">
                        {#each contractTerms(row.contract).lines as line (line)}
                            <p>{line}</p>
                        {/each}
                    </div>
                {/if}
            </li>
        {/each}
    </ul>
</div>

<style>
    .list {
        --cols: 1.6rem minmax(0, 1fr) repeat(3, 3rem);
        font-size: 0.85rem;
    }

    .head,
    .line {
        display: grid;
        grid-template-columns: var(--cols);
        align-items: center;
        gap: 4px;
    }

    .head {
        position: sticky;
        top: 30px;
        z-index: 1;
        padding: 2px 0 4px;
        background: rgb(13 30 45);
        border-bottom: 1px solid rgb(232 195 90 / 0.45);
        color: #e8c35a;
        font-size: 0.7rem;
        font-weight: 600;
        text-align: center;
    }

    /* On cream, as the table centre's legend has them: a black suit is lost on the navy. */
    .signs {
        display: inline-flex;
        justify-content: center;
        justify-self: center;
        gap: 1px;
        height: 14px;
        padding: 1px 2px;
        border-radius: 3px;
        background: #f7f3ec;
    }

    ul {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        padding: 3px 0;
        border-bottom: 1px solid rgb(241 231 207 / 0.08);
    }

    .unfolded {
        background: rgb(232 195 90 / 0.08);
    }

    .rank {
        color: rgb(241 231 207 / 0.6);
        font-size: 0.75rem;
        font-variant-numeric: tabular-nums;
        text-align: right;
    }

    .name {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        min-width: 0;
        padding: 2px 0;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        font-weight: 600;
        text-align: left;
        cursor: help;
    }

    .group {
        color: rgb(241 231 207 / 0.55);
        font-size: 0.65rem;
        font-weight: 400;
        letter-spacing: 0.06em;
        text-transform: uppercase;
    }

    .bid {
        display: flex;
        justify-content: space-around;
        align-items: center;
        height: 34px;
        border: 1.5px solid #e8c35a;
        border-radius: 6px;
        background: rgb(232 195 90 / 0.12);
        color: #f1e7cf;
        font-size: 0.95rem;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
    }

    .bid:disabled {
        border-color: rgb(241 231 207 / 0.15);
        background: none;
        color: rgb(241 231 207 / 0.35);
        font-weight: 400;
    }

    .bid.hold {
        border-style: dashed;
    }

    .bid.picked {
        border-color: #2c6e49;
        background: #bfe3c9;
        color: #1b3a26;
    }

    .terms {
        padding: 4px 4px 2px calc(1.6rem + 4px);
        font-size: 0.78rem;
        line-height: 1.35;
    }

    .terms p {
        margin: 0 0 3px;
    }
</style>
