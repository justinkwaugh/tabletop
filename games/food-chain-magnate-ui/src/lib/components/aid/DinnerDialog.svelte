<script lang="ts">
    import { isServeDinner } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        houseTag,
        menuNote,
        offerMenu,
        offerSum,
        saleFactor,
        servedGoods,
        wantedGoods
    } from '$lib/utils/deliveryTags.js'
    import { list } from '$lib/utils/describe.js'
    import { modal } from '$lib/utils/modal.js'
    import { money } from '$lib/utils/staff.js'
    import GoodIcon from '../GoodIcon.svelte'
    import SaleSum from './SaleSum.svelte'

    const session = getGameSession()
    const report = $derived.by(() => {
        const id = session.shownDinner
        if (!id) return undefined
        const action = session.actions.find((candidate) => candidate.id === id)
        return isServeDinner(action) ? action.metadata : undefined
    })
    const coffee = $derived(report?.earnings.some((earning) => earning.coffee !== 0) ?? false)
    function close() {
        session.shownDinner = undefined
    }
</script>

{#if report}
    <dialog
        class="dinner"
        aria-label="Dinnertime"
        {@attach modal}
        onclose={close}
        onclick={(event) => {
            if (event.target === event.currentTarget) close()
        }}
    >
        <div class="fc-sheet">
            <header>
                <h2>Dinnertime</h2>
                <button type="button" class="fc-button quiet" onclick={close}>Close</button>
            </header>
            <div class="body">
                <ul class="houses">
                    {#each report.sales as sale (sale.house)}
                        {@const chain = sale.playerId ? session.chain(sale.playerId) : undefined}
                        {@const factor = saleFactor(sale)}
                        {@const menu = menuNote(sale)}
                        <li class:unserved={!chain}>
                            <span
                                class="number fc-caps"
                                class:wide={houseTag(sale.house).length > 2}
                                >{houseTag(sale.house)}</span
                            >
                            <span class="wants">
                                {#each sale.playerId ? servedGoods(sale) : wantedGoods(sale.demand) as want (want.good)}
                                    {#if want.count > 4}
                                        <b class="fc-caps">{want.count}×</b>
                                        <GoodIcon good={want.good} size={20} />
                                    {:else}
                                        {#each { length: want.count }, index (index)}
                                            <GoodIcon good={want.good} size={20} />
                                        {/each}
                                    {/if}
                                {/each}
                                {#if factor}
                                    <span class="garden fc-caps">{factor.why} ×{factor.times}</span>
                                {/if}
                            </span>
                            {#if chain && sale.playerId}
                                <span class="served">
                                    <img src={chain.art.logo} alt="" draggable="false" />
                                    <span class="name">{session.nameOf(sale.playerId)}</span>
                                    <span class="income fc-caps">{money(sale.income)}</span>
                                </span>
                            {:else}
                                <span class="served fc-soft">
                                    {sale.offers.length === 0
                                        ? 'Nobody can serve it'
                                        : 'Not served'}
                                </span>
                            {/if}
                            <span class="sum"><SaleSum {sale} total /></span>
                            {#if menu}
                                <span class="offers fc-soft">{menu}.</span>
                            {/if}
                            {#each sale.coffees as cup (cup.placeId)}
                                <span class="offers">
                                    Coffee on the way: {session.nameOf(cup.playerId)}
                                    <b>{money(cup.income)}</b>{cup.fries > 0
                                        ? `, ${money(cup.fries)} of it for fries`
                                        : ''}
                                </span>
                            {/each}
                            {#if sale.coffeePassedUp.length > 0}
                                <span class="offers fc-soft">
                                    Two routes were equally good: no coffee from {list(
                                        [
                                            ...new Set(
                                                sale.coffeePassedUp.map((place) => place.playerId)
                                            )
                                        ].map((playerId) => session.nameOf(playerId)),
                                        'or'
                                    )}.
                                </span>
                            {/if}
                            {#if sale.offers.length > 1}
                                <span class="offers fc-soft">
                                    {#each sale.offers as offer, index (offer.playerId)}
                                        {#if index > 0}{' · '}{/if}
                                        {@const plate = offerMenu(offer, sale.offers)}
                                        {session.nameOf(offer.playerId)}{plate ? `, ${plate}:` : ''}
                                        {money(offer.price)}
                                        + {offer.distance} away{offer.nearer > 0
                                            ? ` − ${offer.nearer}`
                                            : ''} =
                                        {offerSum(offer)}
                                        {#if offer.waitresses > 0}({offer.waitresses}
                                            {offer.waitresses === 1
                                                ? 'waitress'
                                                : 'waitresses'}){/if}
                                    {/each}
                                </span>
                            {/if}
                        </li>
                    {:else}
                        <li class="fc-soft">No house wanted anything tonight.</li>
                    {/each}
                </ul>
                <h3 class="fc-label">Earnings</h3>
                <table>
                    <thead>
                        <tr
                            ><th></th><th>Sales</th>{#if coffee}<th>Coffee</th>{/if}<th
                                >Waitresses</th
                            ><th>CFO</th><th>Total</th></tr
                        >
                    </thead>
                    <tbody>
                        {#each report.earnings as earning (earning.playerId)}
                            <tr>
                                <td class="name">{session.nameOf(earning.playerId)}</td>
                                <td>{money(earning.sales)}</td>
                                {#if coffee}<td>{money(earning.coffee)}</td>{/if}
                                <td>{money(earning.tips)}</td>
                                <td>{money(earning.cfoBonus)}</td>
                                <td class="total"
                                    >{money(
                                        earning.sales +
                                            earning.coffee +
                                            earning.tips +
                                            earning.cfoBonus
                                    )}</td
                                >
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>
        </div>
    </dialog>
{/if}

<style>
    .dinner {
        width: min(94vw, 560px);
    }
    .houses {
        display: flex;
        flex-direction: column;
        margin: 0 0 14px;
        padding: 0;
        list-style: none;
    }
    .houses li {
        display: grid;
        grid-template-columns: minmax(34px, auto) 1fr auto;
        align-items: center;
        gap: 2px 10px;
        padding: 6px 0;
        border-bottom: 1.5px dashed var(--fc-paper-edge);
    }
    .number {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 30px;
        border-radius: 50%;
        background: var(--fc-ink);
        color: var(--fc-paper);
        font-size: 17px;
    }
    .number.wide {
        width: auto;
        padding: 0 7px;
        border-radius: 15px;
        font-size: 12px;
    }
    .wants {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 3px;
    }
    .garden {
        margin-left: 5px;
        padding: 1px 6px;
        border-radius: 4px;
        background: var(--fc-mint);
        font-size: 12px;
    }
    .served {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 14px;
    }
    .served img {
        width: 26px;
        height: 26px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 50%;
        object-fit: cover;
    }
    .name {
        font-weight: 600;
    }
    .income {
        font-size: 18px;
    }
    .sum {
        grid-column: 2 / -1;
        font-size: 13.5px;
    }
    .sum:empty {
        display: none;
    }
    .offers {
        grid-column: 2 / -1;
        font-size: 12.5px;
    }
    .unserved .number {
        background: var(--fc-steel);
    }
    h3 {
        margin: 0 0 4px;
    }
    table {
        width: 100%;
        border-collapse: collapse;
        font-size: 14.5px;
    }
    th {
        font-family: var(--fc-caps);
        font-size: 12px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--fc-ink-soft);
        text-align: right;
        padding: 2px 6px;
    }
    td {
        padding: 4px 6px;
        border-top: 1.5px dashed var(--fc-paper-edge);
        text-align: right;
    }
    td.name {
        text-align: left;
    }
    td.total {
        font-family: var(--fc-caps);
        font-size: 17px;
        font-weight: 700;
    }
</style>
