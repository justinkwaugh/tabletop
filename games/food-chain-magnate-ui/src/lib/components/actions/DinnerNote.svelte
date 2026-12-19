<script lang="ts">
    import { MediaQuery } from 'svelte/reactivity'
    import { houseName } from '@tabletop/food-chain-magnate'
    import {
        decidedBy,
        houseTag,
        menuNote,
        saleFactor,
        saleSum,
        servedGoods,
        wantedGoods
    } from '$lib/utils/deliveryTags.js'
    import { coffeeByChain, dinnerSummary } from '$lib/utils/dinnerSummary.js'
    import { list } from '$lib/utils/describe.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { money } from '$lib/utils/staff.js'
    import SaleSum from '../aid/SaleSum.svelte'
    import GoodIcon from '../GoodIcon.svelte'

    let { onshow }: { onshow?: () => void } = $props()

    const session = getGameSession()

    const liesAcrossTable = new MediaQuery('(width < 1100px)')
    const folded = $derived(liesAcrossTable.current && session.dinnerNoteFolded)

    const dinner = $derived(session.dinner)
    const takings = $derived(
        dinner
            ? dinnerSummary(dinner.report).chains.map((taking) => ({
                  ...taking,
                  chain: session.chain(taking.playerId)
              }))
            : []
    )
    const shown = $derived(session.delivery)
    const mine = $derived(takings.find((taking) => taking.playerId === session.myPlayerId))

    const decided = $derived(shown ? decidedBy(shown.offers) : undefined)
    const coffee = $derived.by(() => {
        if (!shown) return undefined
        const bought = coffeeByChain(shown.coffees).map(
            ({ playerId, cups, income }) =>
                `${cups === 1 ? 'a coffee' : `${cups} coffees`} from ${session.nameOf(playerId)} (${money(income)})`
        )
        const passedUp = [...new Set(shown.coffeePassedUp.map((place) => place.playerId))].map(
            (playerId) => session.nameOf(playerId)
        )
        const told = [
            ...(bought.length > 0 ? [`On the way it bought ${list(bought)}.`] : []),
            ...(passedUp.length > 0
                ? [`Two routes were equally good, so it bought no coffee from ${list(passedUp)}.`]
                : [])
        ]
        return told.length > 0 ? told.join(' ') : undefined
    })

    function show(house: number) {
        const opening = shown?.house !== house
        session.showDelivery(house)
        if (opening) onshow?.()
    }
</script>

{#if dinner}
    <div
        class="note fc-paper"
        class:folded
        class:pointed={session.dinnerPointedAt === dinner.id}
        onanimationend={(event) => {
            if (event.target === event.currentTarget) session.dinnerPointedAt = undefined
        }}
        data-testid="fcm-deliveries"
    >
        <div class="head">
            {#if liesAcrossTable.current}
                <button
                    type="button"
                    class="toggle"
                    aria-expanded={!folded}
                    onclick={() => session.setDinnerNoteFolded(!folded)}
                >
                    <span class="fc-label">Last dinnertime</span>
                    <svg viewBox="0 0 12 8" class="chevron" class:up={!folded} aria-hidden="true"
                        ><path d="M1.5 1.5 6 6l4.5-4.5"></path></svg
                    >
                    {#if folded && mine}
                        <span class="taking own">
                            <img
                                class="logo"
                                src={mine.chain.art.logo}
                                alt="You"
                                draggable="false"
                            />
                            <b>{mine.total > 0 ? '+' : ''}{money(mine.total)}</b>
                        </span>
                    {/if}
                </button>
            {:else}
                <span class="fc-label">Last dinnertime</span>
            {/if}
            <button
                type="button"
                class="bills fc-caps"
                onclick={() => (session.shownDinner = dinner.id)}>See the bills</button
            >
        </div>
        {#if !folded}
            {#if dinner.report.sales.length > 0}
                <ul class="deliveries" aria-label="Deliveries: choose one to see it on the map">
                    {#each dinner.report.sales as sale (sale.house)}
                        {@const chain = sale.playerId ? session.chain(sale.playerId) : undefined}
                        <li>
                            <button
                                type="button"
                                class="delivery"
                                class:on={shown?.house === sale.house}
                                class:unserved={!chain}
                                aria-pressed={shown?.house === sale.house}
                                aria-label="{houseName(sale.house)}{sale.playerId
                                    ? `, served by ${session.nameOf(sale.playerId)}`
                                    : ', not served'}"
                                onclick={() => show(sale.house)}
                            >
                                <span
                                    class="house fc-caps"
                                    class:wide={houseTag(sale.house).length > 2}
                                    >{houseTag(sale.house)}</span
                                >
                                <span class="wants">
                                    {#each sale.playerId ? servedGoods(sale) : wantedGoods(sale.demand) as want (want.good)}
                                        <span class="want">
                                            {#if want.count > 1}<b class="fc-caps">{want.count}×</b
                                                >{/if}
                                            <GoodIcon good={want.good} size={18} />
                                        </span>
                                    {/each}
                                </span>
                                {#if chain}
                                    <img
                                        class="logo"
                                        src={chain.art.logo}
                                        alt=""
                                        draggable="false"
                                    />
                                    <b class="fc-caps">+{money(sale.income)}</b>
                                {:else}
                                    <span class="fc-caps none">No sale</span>
                                {/if}
                            </button>
                        </li>
                    {/each}
                </ul>
                <p class="detail" aria-live="polite">
                    {#if !shown}
                        <span class="takings">
                            {#each takings as taking (taking.playerId)}
                                <span class="taking" title={session.nameOf(taking.playerId)}>
                                    <img
                                        class="logo"
                                        src={taking.chain.art.logo}
                                        alt={session.nameOf(taking.playerId)}
                                        draggable="false"
                                    />
                                    <b>{taking.total > 0 ? '+' : ''}{money(taking.total)}</b>
                                </span>
                            {/each}
                            <span class="fc-soft">Choose a delivery to see it on the map.</span>
                        </span>
                    {:else if shown.playerId}
                        {@const factor = saleFactor(shown)}
                        {@const menu = menuNote(shown)}
                        <b>{session.nameOf(shown.playerId)}</b> served {houseName(shown.house)} for
                        <b>{money(shown.income)}</b>{#if saleSum(shown)}:
                            <SaleSum sale={shown} />{:else if factor}, × {factor.times} for the {factor.why}{/if}.
                        {#if menu}{menu}.{/if}
                        {#if coffee}{coffee}{/if}
                        {#if decided}<span class="fc-soft">{decided}</span>{/if}
                    {:else}
                        Nobody served {houseName(shown.house)}: no chain within reach had everything
                        it wanted.
                    {/if}
                </p>
                <ul class="totals" aria-label="What each chain earned at dinnertime">
                    <li class="fc-label">Earnings</li>
                    {#each takings as taking (taking.playerId)}
                        <li>
                            <img
                                class="logo"
                                src={taking.chain.art.logo}
                                alt=""
                                draggable="false"
                            />
                            <span class="who">
                                {session.nameOf(taking.playerId)}
                                {#if taking.parts.some((part) => part.label !== 'sales')}
                                    <span class="parts fc-soft"
                                        >{taking.parts
                                            .map((part) => `${money(part.amount)} ${part.label}`)
                                            .join(' + ')}</span
                                    >
                                {/if}
                            </span>
                            <b class="fc-caps">{taking.total > 0 ? '+' : ''}{money(taking.total)}</b
                            >
                        </li>
                    {/each}
                </ul>
            {:else}
                <p class="detail fc-soft">No house wanted anything.</p>
            {/if}
        {/if}
    </div>
{/if}

<style>
    .note {
        position: sticky;
        top: 0;
        z-index: 5;
        display: flex;
        flex-shrink: 0;
        flex-direction: column;
        gap: 5px;
        padding: 6px 12px 8px;
        border-top: 1.5px dashed var(--fc-paper-edge);
        border-bottom: 2px solid var(--fc-ink);
        font-size: 14px;
    }
    /* docs/phone-rendering.md: the flash is the opacity of a layer between the note's paper and
       what is written on it, never the note's own background. */
    .note.pointed::before {
        position: absolute;
        inset: 0;
        z-index: -1;
        border-radius: inherit;
        background: var(--fc-mustard);
        opacity: 0;
        pointer-events: none;
        content: '';
        animation: pointed 0.7s ease-in-out 2;
    }
    @keyframes pointed {
        50% {
            opacity: 1;
        }
    }
    @media (prefers-reduced-motion: reduce) {
        .note.pointed::before {
            animation: none;
        }
    }
    .head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
    }
    .toggle {
        display: flex;
        flex: 1;
        align-items: center;
        gap: 8px;
        min-width: 0;
        min-height: 30px;
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    .chevron {
        width: 12px;
        height: 8px;
        flex-shrink: 0;
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 1.8;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    .chevron.up {
        transform: rotate(180deg);
    }
    /* A folded note sticking over the table left taps on the seat pills and the menu dead in the
       installed iPhone app until something re-laid the table out. */
    .note.folded {
        position: relative;
        padding-bottom: 6px;
    }
    .taking.own {
        margin-left: 4px;
    }
    .takings {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 3px 12px;
    }
    .taking {
        display: inline-flex;
        align-items: center;
        gap: 4px;
    }
    .logo {
        width: 22px;
        height: 22px;
        flex-shrink: 0;
        border: 1.2px solid var(--fc-ink);
        border-radius: 50%;
        object-fit: cover;
    }
    .bills {
        padding: 3px 11px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 999px;
        background: #fdf6e3;
        color: var(--fc-ink);
        font-size: 13px;
        cursor: pointer;
    }
    .deliveries {
        display: flex;
        gap: 6px;
        margin: -3px -4px -2px;
        padding: 4px 4px 5px;
        overflow-x: auto;
        list-style: none;
        scrollbar-width: thin;
    }
    .deliveries li {
        flex: none;
    }
    .delivery {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 36px;
        padding: 0 10px 0 4px;
        border: 1.5px solid var(--fc-ink);
        border-radius: 999px;
        background: #fdf6e3;
        color: var(--fc-ink);
        font-size: 15px;
        white-space: nowrap;
        cursor: pointer;
    }
    .delivery.on {
        box-shadow: 0 0 0 3px var(--fc-mustard);
    }
    .delivery.on .house {
        background: var(--fc-mustard);
        color: var(--fc-ink);
    }
    .want {
        display: inline-flex;
        align-items: center;
        gap: 2px;
    }
    .delivery.unserved {
        border-style: dashed;
    }
    .house {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: none;
        width: 26px;
        height: 26px;
        border-radius: 50%;
        background: var(--fc-ink);
        color: #f7edd6;
        font-size: 15px;
        font-weight: 700;
    }
    .house.wide {
        width: auto;
        padding: 0 7px;
        border-radius: 13px;
        font-size: 12px;
    }
    .wants {
        display: inline-flex;
        align-items: center;
        gap: 3px;
    }
    .none {
        font-size: 13px;
        opacity: 0.7;
    }
    .detail {
        margin: 0;
        min-height: 1.4em;
        line-height: 1.4;
    }
    .totals {
        display: none;
    }
    @media (min-width: 1100px) {
        .note {
            position: relative;
            grid-area: note;
            gap: 8px;
            min-height: 0;
            padding: 10px 12px 12px;
            border-top: none;
            border-bottom: none;
            border-left: 2px solid var(--fc-ink);
        }
        .deliveries {
            flex-direction: column;
            flex: 0 1 auto;
            min-height: 0;
            overflow-x: visible;
            overflow-y: auto;
        }
        .delivery {
            display: flex;
            width: 100%;
            height: auto;
            min-height: 36px;
            border-radius: 18px 8px 8px 18px;
            white-space: normal;
        }
        .wants {
            flex: 1;
            flex-wrap: wrap;
        }
        .detail {
            flex-shrink: 0;
            padding-top: 8px;
            border-top: 1.5px dashed var(--fc-paper-edge);
        }
        .taking {
            display: none;
        }
        .totals {
            display: flex;
            flex-shrink: 0;
            flex-direction: column;
            gap: 6px;
            margin: 0;
            padding: 8px 0 0;
            border-top: 1.5px dashed var(--fc-paper-edge);
            list-style: none;
        }
        .totals li {
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .totals .who {
            display: flex;
            flex: 1;
            flex-direction: column;
            min-width: 0;
            font-weight: 600;
            line-height: 1.2;
        }
        .parts {
            font-size: 12px;
            font-weight: 400;
        }
        .totals b {
            font-size: 17px;
        }
    }
</style>
