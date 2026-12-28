<script lang="ts">
    import { MachineState, partnerSuit, sameBid, suitOf, type ContractBid } from '@tabletop/vira'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        BidGroupKind,
        bidTable,
        cellTitle,
        RankedSlots,
        rankedBands,
        type BidCell,
        type BidRow
    } from '$lib/utils/bidTable.js'
    import ContractTerms from './ContractTerms.svelte'
    import SuitIcon from './SuitIcon.svelte'

    // The bid menu where there is room: the printed table in Ray Gallardo's layout, read band by
    // band from 1 to 40, in the phone list's colours. A bid open to the player is a button that
    // picks it or bids, as To bid says; the rest are faded numbers. The high bid's pawn, in its
    // bidder's colour, stands inside its cell, left of its number.
    const gameSession = getGameSession()
    const game = $derived(gameSession.gameState)
    const preference = $derived(suitOf(game.preferenceCard))
    const groups = $derived(bidTable({ tringel: game.tringel }))
    const bands = $derived(rankedBands(groups))
    const high = $derived(game.auction.high)
    const upgrading = $derived(game.machineState === MachineState.Upgrading)
    const pawnFill = $derived(
        high ? gameSession.colors.getPlayerBgColorValue(high.playerId) : 'transparent'
    )
    // Köpmisär has one column of pinnar; every other group three.
    const columnsOf = (slot: number) => (RankedSlots[slot] === BidGroupKind.KopMisar ? 1 : 3)
    // The negative solos' names run across the positive buys and the gambling contracts, their
    // pinnar in the last gambling column: the buys' name and three columns, the gap, the gambling
    // contracts' rank, name and two columns.
    const MisarNameColumns = 9

    function isOpen(bid: ContractBid): boolean {
        return gameSession.tableBids.some((offered) => sameBid(offered, bid))
    }

    function isPicked(bid: ContractBid): boolean {
        return gameSession.pickedBid !== undefined && sameBid(gameSession.pickedBid, bid)
    }

    function isHigh(bid: ContractBid): boolean {
        return high !== undefined && sameBid(high.bid, bid)
    }

    function titleOf(kind: BidGroupKind): string {
        return groups.find((group) => group.kind === kind)?.title ?? ''
    }
</script>

{#snippet cell(row: BidRow, cell: BidCell)}
    {@const pinnar = cell.turnedPinnar ?? [cell.pinnar]}
    <td
        class="cell"
        class:turned={pinnar.length > 1}
        class:high={isHigh(cell.bid)}
        colspan={pinnar.length}
    >
        {#if isOpen(cell.bid)}
            <button
                type="button"
                class="bid"
                class:picked={isPicked(cell.bid)}
                class:hold={isHigh(cell.bid)}
                aria-label="{isHigh(cell.bid) ? (upgrading ? 'Keep. ' : 'Hold. ') : ''}{cellTitle(
                    row,
                    cell
                )}"
                title={cellTitle(row, cell)}
                onclick={() => gameSession.pickOrBid(cell.bid)}
                >{#each pinnar as amount, index (index)}<span class="amount">{amount}</span
                    >{/each}</button
            >
        {:else}
            <span class="value" title={cellTitle(row, cell)}
                >{#each pinnar as amount, index (index)}<span class="amount">{amount}</span
                    >{/each}</span
            >
        {/if}
        {#if isHigh(cell.bid)}
            <svg class="pawn" viewBox="-16 -22 32 40" aria-hidden="true">
                <path
                    d="M-11 12 C-9 0 -5 -3 -5 -8 A7 7 0 1 1 5 -8 C5 -3 9 0 11 12 Z"
                    fill={pawnFill}
                    stroke="#1b1206"
                    stroke-width="1.6"
                ></path>
            </svg>
        {/if}
    </td>
{/snippet}

{#snippet name(row: BidRow, colspan: number)}
    <td class="rank">{row.rank}</td>
    <th scope="row" class="name" {colspan}
        ><ContractTerms contract={row.contract}>{row.name}</ContractTerms></th
    >
{/snippet}

{#snippet slot(index: number, row: BidRow | undefined)}
    {#if index > 0}<td class="gap"></td>{/if}
    {#if row}
        {@render name(row, 1)}
        {#each row.cells as one (one.bid.colour ?? 'one')}
            {@render cell(row, one)}
        {/each}
        <!-- Gök has one cell among gask's three: the others are dots, as printed. -->
        {#each { length: columnsOf(index) - row.cells.reduce((count, one) => count + (one.turnedPinnar?.length ?? 1), 0) }, dot (dot)}
            <td class="cell empty" aria-hidden="true">•</td>
        {/each}
    {:else}
        <td class="blank" colspan={2 + columnsOf(index)}></td>
    {/if}
{/snippet}

<div class="sheet">
    <table>
        <thead>
            <tr>
                {#each RankedSlots as kind, index (kind)}
                    {#if index > 0}<th class="gap"></th>{/if}
                    <th class="caption" colspan={2 + columnsOf(index)}>{titleOf(kind)}</th>
                {/each}
            </tr>
            <tr class="columns">
                {#each RankedSlots as kind, index (kind)}
                    {#if index > 0}<th class="gap"></th>{/if}
                    <th colspan="2"></th>
                    {#if kind === BidGroupKind.KopMisar}
                        <th class="column">Pinnar</th>
                    {:else if kind === BidGroupKind.Turned}
                        <th class="column turned-column" title="Common trumps turned">Common</th>
                        <th class="column turned-column" title="Second Preference trumps turned"
                            ><span class="signs"><SuitIcon suit={partnerSuit(preference)} /></span
                            ></th
                        >
                        <th class="column turned-column" title="Preference trumps turned"
                            ><span class="signs"><SuitIcon suit={preference} /></span></th
                        >
                    {:else}
                        <th class="column" title="Bid plain">Plain</th>
                        <th class="column" title="Bid in colour"
                            ><span class="signs"
                                ><SuitIcon suit={preference} /><SuitIcon
                                    suit={partnerSuit(preference)}
                                /></span
                            ></th
                        >
                        <th class="column" title="Bid in Preference"
                            ><span class="signs"><SuitIcon suit={preference} /></span></th
                        >
                    {/if}
                {/each}
            </tr>
        </thead>
        <tbody>
            {#each bands as band, index (index)}
                <tr>
                    {#if band.misar}
                        {@render name(band.misar, MisarNameColumns)}
                        {#each band.misar.cells as one (one.bid.colour ?? 'one')}
                            {@render cell(band.misar, one)}
                        {/each}
                    {:else if band.misarHeading}
                        <th class="caption sub" colspan={MisarNameColumns + 1}
                            >{titleOf(BidGroupKind.SoloMisar)}</th
                        >
                        <th class="column sub">Pinnar</th>
                    {:else}
                        {@render slot(0, band.slots[0])}
                        {@render slot(1, band.slots[1])}
                    {/if}
                    {#each [2, 3, 4] as index (index)}
                        {@render slot(index, band.slots[index])}
                    {/each}
                </tr>
            {/each}
        </tbody>
    </table>
</div>

<style>
    /* The phone list's colours on the printed table. */
    .sheet {
        padding: 2px 2px 6px;
        background: rgb(13 30 45);
        color: #f1e7cf;
        font-family: inherit;
    }

    table {
        border-collapse: collapse;
    }

    th,
    td {
        height: 24px;
        padding: 0;
        border-bottom: 1px solid rgb(241 231 207 / 0.08);
    }

    .gap,
    .blank {
        border-bottom: 0;
    }

    /* The gaps between groups give way first in a narrow menu. */
    .gap {
        width: 16px;
        min-width: 10px;
    }

    /* A group's name takes a second line where its columns are too narrow for one. */
    .caption {
        height: 30px;
        border-bottom: 0;
        font-size: 0.68rem;
        line-height: 1.15;
        font-weight: 600;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        text-align: left;
        color: rgb(241 231 207 / 0.55);
        vertical-align: bottom;
    }

    .columns th,
    .sub {
        height: 20px;
        border-bottom: 1px solid rgb(232 195 90 / 0.45);
    }

    .columns th,
    .column {
        color: #e8c35a;
        font-size: 0.7rem;
        font-weight: 600;
    }

    .columns .gap {
        border-bottom: 0;
    }

    /* The headings stick under the menu's title (30px) as the bands scroll. */
    thead th {
        position: sticky;
        top: 30px;
        z-index: 1;
        background: rgb(13 30 45);
    }

    .columns th {
        top: 60px;
    }

    .column {
        width: 40px;
        text-align: center;
    }

    /* The gambling contracts' three columns share the width "Common" needs, so the thirds of a turned bid
       sit under their headings. */
    .turned-column {
        width: 48px;
    }

    /* On cream, as the table centre's legend has them: a black suit is lost on the navy. */
    .signs {
        display: inline-flex;
        gap: 1px;
        height: 14px;
        padding: 1px 2px;
        border-radius: 3px;
        background: #f7f3ec;
        vertical-align: middle;
    }

    .signs :global(.suit) {
        width: 12px;
        height: 12px;
    }

    .rank {
        width: 22px;
        padding-right: 4px;
        color: rgb(241 231 207 / 0.6);
        font-size: 0.72rem;
        font-variant-numeric: tabular-nums;
        text-align: right;
    }

    .name {
        padding-right: 8px;
        font-size: 0.85rem;
        font-weight: 600;
        text-align: left;
        white-space: nowrap;
    }

    /* Never narrower than its widest amount, 128, needs. */
    .cell {
        position: relative;
        width: 40px;
        min-width: 34px;
        padding: 0 2px;
        text-align: center;
    }

    .value,
    .bid {
        display: inline-grid;
        place-items: center;
        box-sizing: border-box;
        width: 100%;
        height: 20px;
        border-radius: 6px;
        line-height: 1;
        font-size: 0.85rem;
        font-variant-numeric: tabular-nums;
    }

    .value {
        color: rgb(241 231 207 / 0.35);
    }

    .empty {
        font-size: 0.7rem;
        color: rgb(241 231 207 / 0.3);
    }

    /* A turned contract is one bid across the three columns: its pinnar in equal thirds, each
       under its column's heading. */
    .turned .value,
    .turned .bid {
        grid-template-columns: repeat(3, 1fr);
    }

    .amount {
        display: inline-block;
        min-width: 1ch;
    }

    .bid {
        border: 1.5px solid #e8c35a;
        background: rgb(232 195 90 / 0.12);
        color: #f1e7cf;
        font-weight: 600;
        cursor: pointer;
    }

    .bid:hover {
        background: rgb(232 195 90 / 0.3);
    }

    .bid.hold {
        border-style: dashed;
    }

    .bid.picked {
        border-color: #2c6e49;
        background: #bfe3c9;
        color: #1b3a26;
    }

    /* The high bid's pawn stands inside its cell, at the left, and its number moves right of it
       at full strength. */
    .high .value,
    .high .bid {
        padding-left: 12px;
    }

    .high .value {
        color: #f1e7cf;
    }

    .turned.high .value,
    .turned.high .bid {
        padding-left: 0;
    }

    .pawn {
        position: absolute;
        left: 5px;
        top: 50%;
        width: 12px;
        height: 16px;
        transform: translateY(-55%);
        pointer-events: none;
    }
</style>
