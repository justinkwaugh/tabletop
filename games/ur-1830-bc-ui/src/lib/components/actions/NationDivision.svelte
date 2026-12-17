<script lang="ts">
    import { MachineState, NATIONS, treatyPrice, type NationId } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import OwnershipMarker from '../board/OwnershipMarker.svelte'
    import Amount from './Amount.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)
    const me = $derived(session.myPlayerId)
    const auction = $derived(session.nationAuction)
    const dividing = $derived(gameState.machineState === MachineState.DividingNations)
    const actionable = $derived(dividing && session.canAct)
    const auctionTurn = $derived(!!auction && session.canAct)

    let offerAmounts: Partial<Record<NationId, number>> = $state({})
    let raise = $state(0)
    const raiseAmount = $derived(Math.max(raise, session.minimumNationBid))

    const cash = $derived(me ? gameState.money(me) : 0)
    const held = $derived(
        gameState.nations.reduce((sum, nation) => {
            const top = nation.offers.at(-1)
            return top && top.playerId === me && !owned(nation.id) ? sum + top.amount : sum
        }, 0)
    )

    function owned(nationId: NationId) {
        const nation = gameState.nation(nationId)
        return nation.ownerPlayerId !== undefined || nation.ownerKingdomId !== undefined
    }

    function offerAmount(nationId: NationId) {
        const minimum = session.minimumOffer(nationId)
        return Math.max(offerAmounts[nationId] ?? minimum, minimum)
    }

    const columns = $derived(actionable ? 5 : 4)
</script>

{#snippet marker(playerId: string)}
    <svg class="marker" viewBox="-10 -10 20 20" aria-hidden="true">
        <OwnershipMarker x={0} y={0} size={18} color={session.colors.getPlayerColor(playerId)} />
    </svg>
{/snippet}

<div class="division">
    <table>
        <thead>
            <tr>
                {#if actionable}<th><span class="sr-only">Action</span></th>{/if}
                <th>Nation</th>
                <th class="num wide">Tribute</th>
                <th class="num wide">Price</th>
                <th>Offers</th>
            </tr>
        </thead>
        <tbody>
            {#each gameState.nations as nation (nation.id)}
                {@const definition = NATIONS[nation.id]}
                {@const isOwned = owned(nation.id)}
                {@const treaty = dividing && session.treatyNationId === nation.id}
                {@const auctioned = auction?.nationId === nation.id}
                {@const staged = session.offerTarget === nation.id}
                {@const price = treaty ? treatyPrice(gameState, nation.id) : definition.price}
                <tr class:owned={isOwned} class:now={treaty || auctioned} class:staged>
                    {#if actionable}
                        <td class="action">
                            {#if treaty}
                                <button
                                    class="ur-button warm small"
                                    onclick={() => session.acquireNation()}>Take</button
                                >
                            {:else if !isOwned && !staged && session.offerableNations.includes(nation.id)}
                                <button
                                    class="ur-button plain small"
                                    onclick={() => session.chooseOfferNation(nation.id)}
                                    >Offer</button
                                >
                            {/if}
                        </td>
                    {/if}
                    <th scope="row">
                        <span class="name">{definition.name}</span>
                        {#if treaty}<small class="tag">treaty</small>{/if}
                        {#if auctioned}<small class="tag">auction</small>{/if}
                        <span class="terms"
                            ><b class="tribute">+{definition.yield}</b> tribute · <b>{price}</b> price</span
                        >
                    </th>
                    <td class="num wide tribute">+{definition.yield}</td>
                    <td class="num wide">{price}</td>
                    <td
                        ><div class="offers">
                            {#if nation.ownerPlayerId}
                                <span class="bid"
                                    >{@render marker(nation.ownerPlayerId)}{session.nameOf(
                                        nation.ownerPlayerId
                                    )}</span
                                >
                            {:else if nation.offers.length > 0}
                                {#each [...nation.offers].reverse() as offer, index (offer.playerId)}
                                    <span
                                        class="bid"
                                        class:top={index === 0}
                                        class:mine={offer.playerId === me}
                                        title="{session.nameOf(
                                            offer.playerId
                                        )} · {offer.amount}{index === 0 ? ' · held' : ''}"
                                        >{@render marker(offer.playerId)}{offer.amount}</span
                                    >
                                {/each}
                            {:else}
                                <span class="none">—</span>
                            {/if}
                        </div></td
                    >
                </tr>
                {#if staged && actionable}
                    <tr class="stage">
                        <td colspan={columns}
                            ><div class="line">
                                <span class="label">Your offer for {definition.name}</span>
                                <span class="controls"
                                    ><Amount
                                        label="Offer for {definition.name}"
                                        bind:value={
                                            () => offerAmount(nation.id),
                                            (next) => (offerAmounts[nation.id] = next)
                                        }
                                        min={session.minimumOffer(nation.id)}
                                        max={session.offerCeiling(nation.id)}
                                    />
                                    <button
                                        class="ur-button warm small"
                                        disabled={offerAmount(nation.id) >
                                            session.offerCeiling(nation.id)}
                                        onclick={() =>
                                            session.offerForNation(
                                                nation.id,
                                                offerAmount(nation.id)
                                            )}>Offer {offerAmount(nation.id)}</button
                                    ></span
                                >
                            </div></td
                        >
                    </tr>
                {/if}
                {#if auctioned && auction}
                    <tr class="stage">
                        <td colspan={columns}
                            ><div class="line">
                                <span class="label">High bid</span>
                                <span class="bid top"
                                    >{@render marker(auction.highBidderId)}{auction.highBid}</span
                                >
                                <span class="label">Bidding</span>
                                {#each auction.bidderIds as bidderId (bidderId)}
                                    <span class="bid" title={session.nameOf(bidderId)}
                                        >{@render marker(bidderId)}</span
                                    >
                                {/each}
                                {#if auctionTurn}
                                    <span class="controls"
                                        ><Amount
                                            label="Your bid"
                                            bind:value={() => raiseAmount, (next) => (raise = next)}
                                            min={session.minimumNationBid}
                                            max={cash}
                                        />
                                        <button
                                            class="ur-button warm small"
                                            disabled={raiseAmount > cash}
                                            onclick={() => session.bidForNation(raiseAmount)}
                                            >Bid {raiseAmount}</button
                                        ></span
                                    >
                                {/if}
                            </div></td
                        >
                    </tr>
                {/if}
            {/each}
        </tbody>
    </table>
    {#if me}
        <aside>
            <span>Cash <b>{cash}</b></span>
            {#if held > 0}<span>Held in offers <b>{held}</b></span>{/if}
            {#if actionable}
                <button class="ur-button plain" onclick={() => session.passNations()}>Pass</button>
            {:else if auctionTurn}
                <button class="ur-button plain" onclick={() => session.declineNation()}
                    >Withdraw</button
                >
            {/if}
        </aside>
    {/if}
</div>

<style>
    .division {
        container-type: inline-size;
        display: flex;
        gap: 12px 28px;
        align-items: flex-start;
        flex-wrap: wrap;
    }
    table {
        flex: 0 1 560px;
        border-collapse: collapse;
        font-size: 14px;
    }
    thead th {
        padding: 0 8px 4px;
        color: #8a7860;
        font-size: 10px;
        font-weight: 600;
        letter-spacing: 0.1em;
        text-align: left;
        text-transform: uppercase;
    }
    td,
    tbody th {
        padding: 4px 8px;
        border-top: 1px solid #e2d3b6;
        text-align: left;
        vertical-align: middle;
    }
    tbody th {
        font-family: 'Ur Ruqaa', serif;
        font-size: 18px;
        font-weight: 400;
        color: #8a3f38;
        white-space: nowrap;
    }
    .num {
        text-align: right;
        font-family: 'Ur Garamond', serif;
        font-size: 17px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
    }
    thead th.num {
        text-align: right;
        font-family: inherit;
        font-size: 10px;
    }
    .tribute {
        color: #3e7a3a;
    }
    tr.owned > * {
        color: #9a8a72;
    }
    tr.owned th {
        color: #b08a84;
    }
    tr.now > *,
    tr.staged > * {
        background: #f6e3b4;
    }
    .tag {
        margin-left: 6px;
        padding: 1px 6px;
        border-radius: 3px;
        background: #c9483f;
        color: #fbf6ec;
        font-family: 'Ur Inter', sans-serif;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        vertical-align: 2px;
    }
    .action {
        width: 1px;
        white-space: nowrap;
    }
    .offers {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 10px;
        align-items: center;
    }
    .bid {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        color: #8a7860;
    }
    .bid.top {
        color: inherit;
        font-weight: 700;
    }
    .bid.mine {
        text-decoration: underline;
        text-decoration-thickness: 1.5px;
        text-underline-offset: 3px;
    }
    tr.owned .bid {
        color: #9a8a72;
        font-weight: 600;
    }
    .marker {
        flex: none;
        width: 18px;
        height: 18px;
    }
    .none {
        color: #b8a68a;
    }
    tr.stage > td {
        border-top: none;
        background: #f6e3b4;
        padding: 2px 8px 8px;
    }
    .line {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px 10px;
    }
    .controls {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .terms {
        display: none;
    }
    .label {
        color: #8a7860;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }
    aside {
        display: flex;
        flex-direction: column;
        gap: 6px;
        align-items: flex-start;
        font-size: 13px;
        color: #6b5a46;
    }
    aside b {
        color: var(--ur-bitumen);
        font-size: 15px;
    }
    .division :global(.ur-button.small),
    .division :global(.amount) {
        box-sizing: border-box;
        height: 30px;
    }
    .division :global(.ur-button.small) {
        display: inline-flex;
        align-items: center;
        padding: 0 10px;
        font-size: 13px;
    }
    .division :global(.amount .value) {
        display: flex;
        align-items: center;
        justify-content: center;
        padding-block: 0;
    }
    /* Narrow panels fold Tribute and Price under the nation's name. */
    @container (max-width: 520px) {
        .wide {
            display: none;
        }
        tbody th {
            white-space: normal;
            line-height: 1.15;
        }
        .name {
            white-space: nowrap;
        }
        .terms {
            display: block;
            margin-top: 1px;
            color: #8a7860;
            font-family: 'Ur Inter', sans-serif;
            font-size: 11px;
        }
        .terms b {
            font-weight: 700;
            color: var(--ur-bitumen);
        }
        .terms b.tribute {
            color: #3e7a3a;
        }
        .controls {
            flex-basis: 100%;
        }
        aside {
            flex-direction: row;
            flex-wrap: wrap;
            align-items: center;
            gap: 6px 16px;
            width: 100%;
        }
        aside button {
            margin-left: auto;
        }
    }
    .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
    }
</style>
