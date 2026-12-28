<script lang="ts">
    import {
        BidColour,
        MachineState,
        partnerSuit,
        sameBid,
        suitOf,
        type Contract,
        type ContractBid
    } from '@tabletop/vira'
    import { tick } from 'svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        BidGroupKind,
        bidTable,
        cellTitle,
        openBands,
        rankedBands,
        RankedSlots,
        shortName,
        type BidCell,
        type BidRow
    } from '$lib/utils/bidTable.js'
    import { contractTerms } from '$lib/utils/contractSummary.js'
    import { pinnarText } from '$lib/utils/contractText.js'
    import SuitIcon from './SuitIcon.svelte'
    import TermLines from './TermLines.svelte'

    // The bid menu on a phone: the printed table as on a wide screen, but its cells hold only the
    // contracts, from the first one with a bid open to the player. A tap on a contract tells its
    // terms at the foot of the menu, over a large button for each of its bids; a tap on one of
    // those picks the bid or bids, as To bid says.
    // In a `short` menu the panel gives only the goal, on the contract's line, until More is tapped.
    let { short = false }: { short?: boolean } = $props()

    const gameSession = getGameSession()
    const game = $derived(gameSession.gameState)
    const groups = $derived(bidTable({ tringel: game.tringel }))
    const bands = $derived(openBands(rankedBands(groups), gameSession.tableBids))
    const preference = $derived(suitOf(game.preferenceCard))
    const high = $derived(game.auction.high)
    const upgrading = $derived(game.machineState === MachineState.Upgrading)
    const pawnFill = $derived(
        high ? gameSession.colors.getPlayerBgColorValue(high.playerId) : 'transparent'
    )
    const heading = (kind: BidGroupKind) => groups.find((group) => group.kind === kind)?.name ?? ''

    // Undefined until the player taps a contract; a bid already picked shows its own.
    let tapped: Contract | undefined = $state()
    let telling = $state(false)
    const shown = $derived(tapped ?? gameSession.pickedBid?.contract)
    const row = $derived(
        groups.flatMap((group) => group.rows).find((candidate) => candidate.contract === shown)
    )
    const terms = $derived(row ? contractTerms(row.contract).lines : [])
    // What a player needs to choose it; More tells the rest.
    const brief = $derived(terms.filter(({ label }) => label === 'Goal' || label === 'Cards'))
    const goal = $derived(terms.find(({ label }) => label === 'Goal')?.text)

    let panel: HTMLElement | undefined = $state()

    function isOpen(bid: ContractBid): boolean {
        return gameSession.tableBids.some((offered) => sameBid(offered, bid))
    }

    function isPicked(bid: ContractBid): boolean {
        return gameSession.pickedBid !== undefined && sameBid(gameSession.pickedBid, bid)
    }

    function isHigh(bid: ContractBid): boolean {
        return high !== undefined && sameBid(high.bid, bid)
    }

    function pinnarOf(cell: BidCell): string {
        const pinnar = cell.turnedPinnar
        return pinnar === undefined
            ? pinnarText(cell.pinnar)
            : `${pinnar.slice(0, -1).join(', ')} or ${pinnar.at(-1)} pinnar, by the trumps turned`
    }

    // The panel may come to cover the contract tapped: the menu then scrolls it clear.
    async function show(contract: Contract, cell: HTMLElement) {
        tapped = contract
        await tick()
        const menu = cell.closest<HTMLElement>('.menu')
        if (!menu || !panel) {
            return
        }
        const covered = cell.getBoundingClientRect().bottom - panel.getBoundingClientRect().top + 6
        if (covered > 0) {
            menu.scrollTop += covered
        }
    }
</script>

{#snippet contract(row: BidRow | undefined, wide = false)}
    {#if row}
        {@const held = high?.bid.contract === row.contract}
        <button
            type="button"
            class="contract"
            class:wide
            class:closed={!row.cells.some((cell) => isOpen(cell.bid))}
            class:held
            class:shown={shown === row.contract}
            aria-pressed={shown === row.contract}
            aria-label="{row.name}{held ? ', the high bid' : ''}"
            onclick={(event) => show(row.contract, event.currentTarget)}
        >
            {#if held}
                <svg class="pawn" viewBox="-13 -17 26 31" aria-hidden="true">
                    <path
                        d="M-11 12 C-9 0 -5 -3 -5 -8 A7 7 0 1 1 5 -8 C5 -3 9 0 11 12 Z"
                        fill={pawnFill}
                        stroke="#f1e7cf"
                        stroke-width="1.6"
                    ></path>
                </svg>
            {:else}
                <span class="rank">{row.rank}</span>
            {/if}
            <span class="full">{row.name}</span><span class="short">{shortName(row)}</span>
        </button>
    {:else}
        <span class:wide></span>
    {/if}
{/snippet}

<div class="sheet">
    <div class="grid head">
        {#each RankedSlots as kind (kind)}
            <span>{heading(kind)}</span>
        {/each}
    </div>
    <div class="grid">
        {#each bands as band, index (index)}
            {#if band.misarHeading}
                <span class="wide heading">{heading(BidGroupKind.SoloMisar)}</span>
            {:else if band.misar}
                {@render contract(band.misar, true)}
            {:else}
                {@render contract(band.slots[0])}
                {@render contract(band.slots[1])}
            {/if}
            {#each [2, 3, 4] as slot (slot)}
                {@render contract(band.slots[slot])}
            {/each}
        {/each}
    </div>

    <section class="panel" class:tight={short} aria-label="The contract" bind:this={panel}>
        {#if row}
            <div class="top">
                <span
                    ><span class="name">{row.name}</span>
                    {#if short && !telling}{goal}{/if}</span
                >
                <button
                    type="button"
                    class="more"
                    aria-expanded={telling}
                    onclick={() => (telling = !telling)}>{telling ? 'Less' : 'More'}</button
                >
            </div>
            {#if telling || !short}
                <TermLines lines={telling ? terms : brief} />
            {/if}
            <div class="bids">
                {#each row.cells as cell (cell.bid.colour ?? 'one')}
                    <button
                        type="button"
                        class="bid"
                        class:picked={isPicked(cell.bid)}
                        class:hold={isHigh(cell.bid)}
                        disabled={!isOpen(cell.bid)}
                        aria-label="{isHigh(cell.bid)
                            ? upgrading
                                ? 'Keep. '
                                : 'Hold. '
                            : ''}{cellTitle(row, cell)}"
                        onclick={() => gameSession.pickOrBid(cell.bid)}
                    >
                        <span class="made">
                            {#if row.cells.length === 1}
                                {isHigh(cell.bid) ? (upgrading ? 'Keep' : 'Hold') : 'Bid'}
                                {row.name}
                            {:else if cell.bid.colour === BidColour.Plain}
                                Plain
                            {:else if cell.bid.colour === BidColour.Colour}
                                In colour <span class="signs"
                                    ><SuitIcon suit={preference} /><SuitIcon
                                        suit={partnerSuit(preference)}
                                    /></span
                                >
                            {:else}
                                Preference <span class="signs"><SuitIcon suit={preference} /></span>
                            {/if}
                        </span>
                        <span
                            >{row.cells.length > 1 && isHigh(cell.bid)
                                ? upgrading
                                    ? 'Keep, '
                                    : 'Hold, '
                                : ''}{pinnarOf(cell)}</span
                        >
                    </button>
                {/each}
            </div>
        {:else}
            Choose a contract to see what it asks and its bids.
        {/if}
    </section>
</div>

<style>
    .sheet {
        container: bids / inline-size;
        font-size: 0.8rem;
    }

    .grid {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 4px;
    }

    /* Under the menu's title, 30px tall, as the contracts scroll. */
    .head {
        position: sticky;
        top: 30px;
        z-index: 1;
        padding: 2px 0 5px;
        background: rgb(13 30 45);
        text-align: center;
    }

    .head,
    .heading {
        color: #e8c35a;
        font-size: clamp(0.58rem, 3cqi, 0.7rem);
        font-weight: 600;
        line-height: 1.15;
    }

    .heading {
        align-self: end;
        padding-bottom: 2px;
        text-align: center;
    }

    .wide {
        grid-column: span 2;
    }

    .contract {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        min-width: 0;
        height: 32px;
        padding: 0;
        border: 1.5px solid #e8c35a;
        border-radius: 6px;
        background: rgb(232 195 90 / 0.12);
        color: #f1e7cf;
        font-size: clamp(0.6rem, 3.3cqi, 0.8rem);
        font-weight: 600;
        white-space: nowrap;
    }

    /* The negative solos have the longest names. */
    .contract.wide {
        font-size: clamp(0.58rem, 3.05cqi, 0.8rem);
    }

    .closed {
        border-color: rgb(241 231 207 / 0.15);
        background: none;
        color: rgb(241 231 207 / 0.45);
        font-weight: 400;
    }

    .held {
        border-style: dashed;
    }

    .shown {
        background: #e8c35a;
        color: #1b1206;
    }

    .rank {
        font-size: 0.85em;
        font-weight: 400;
        font-variant-numeric: tabular-nums;
        opacity: 0.75;
    }

    .pawn {
        flex: none;
        width: 11px;
        height: 14px;
    }

    .full {
        display: none;
    }

    @container bids (width >= 560px) {
        .full {
            display: inline;
        }

        .short {
            display: none;
        }
    }

    /* At the foot of the menu, over the contracts, whatever is scrolled. */
    .panel {
        --label-width: 3.6em;
        position: sticky;
        bottom: -6px;
        z-index: 1;
        margin: 8px -8px -6px;
        padding: 7px 10px 10px;
        border-top: 1px solid rgb(232 195 90 / 0.45);
        background: rgb(22 46 66);
        line-height: 1.35;
    }

    .panel.tight {
        padding-block: 4px 8px;
    }

    .tight .bids {
        margin-top: 4px;
    }

    .tight .bid {
        min-height: 38px;
        line-height: 1.15;
    }

    .top {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
    }

    .name {
        color: #9fd3f2;
        font-size: 0.85rem;
        font-weight: 600;
    }

    /* Room for a finger, without room taken. */
    .more {
        margin: -8px -10px;
        padding: 8px 10px;
        text-decoration: underline;
        text-underline-offset: 2px;
    }

    .bids {
        display: flex;
        gap: 6px;
        margin-top: 7px;
    }

    .bid {
        flex: 1 1 0;
        min-width: 0;
        min-height: 46px;
        border: 1.5px solid #e8c35a;
        border-radius: 7px;
        background: rgb(232 195 90 / 0.12);
        color: #f1e7cf;
        line-height: 1.25;
    }

    .bid > span {
        display: block;
    }

    .bid > .made {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        font-weight: 600;
    }

    .bid:disabled {
        border-color: rgb(241 231 207 / 0.15);
        background: none;
        color: rgb(241 231 207 / 0.45);
    }

    .bid.hold {
        border-style: dashed;
    }

    .bid.picked {
        border-color: #2c6e49;
        background: #bfe3c9;
        color: #1b3a26;
    }

    /* On cream, as the table centre's legend has them: a black suit is lost on the navy. */
    .signs {
        display: inline-flex;
        gap: 1px;
        height: 14px;
        padding: 1px 2px;
        border-radius: 3px;
        background: #f7f3ec;
    }
</style>
