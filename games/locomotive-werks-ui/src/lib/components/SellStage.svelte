<script lang="ts">
    import { NoSaleReason, type Shipment } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { SellView } from '$lib/model/session.svelte.js'
    import { orderEffect } from '$lib/utils/describeAction.js'
    import { kindColor, locomotiveName } from '$lib/utils/locomotives.js'
    import ConfirmButton from './ConfirmButton.svelte'
    import DieChange from './DieChange.svelte'
    import PlayerChip from './PlayerChip.svelte'
    import SaleDie from './SaleDie.svelte'
    import StatusLine from './StatusLine.svelte'

    // The sell stage: SELL | HOLD | BILL OF SALE. In the viewer's own selling turn every sale
    // starts in SELL and a press moves it to HOLD and back; the Bill of Sale totals what is sold
    // and one confirm sends it. While someone else sells it shows what the engine will sell for the
    // viewer, or that nothing can sell. Under Buy and Ship, a turn that has bought with nothing to
    // sell shows why, at the cash the purchases leave, and Done · pass sends the turn. Figures come
    // from the engine's sale plans.
    const gameSession = getGameSession()
    const uid = $props.id()

    const AUTO_SELL = 'Sell everything automatically for the rest of this Production'
    const REASONS: Record<NoSaleReason, string> = {
        [NoSaleReason.AllSold]: 'all sold',
        [NoSaleReason.NoOrders]: 'no Existing Orders'
    }

    const view = $derived(gameSession.sellView)
    const sales: Shipment[] = $derived(
        view === SellView.Turn ? gameSession.shipments : gameSession.autoSales
    )
    const sold: Shipment[] = $derived(
        view === SellView.Turn ? gameSession.plannedShipments : gameSession.autoSales
    )
    const held: Shipment[] = $derived(
        view === SellView.Turn
            ? sales.filter((sale) => gameSession.held.includes(sale.locomotiveId))
            : []
    )
    const income = $derived(sold.reduce((sum, sale) => sum + sale.income, 0))
    const cash = $derived(view === SellView.Pass ? gameSession.plannedCash : gameSession.myCash)
    const seller = $derived(gameSession.sellerId)

    function units(count: number): string {
        return `${count} unit${count === 1 ? '' : 's'}`
    }

    function names(list: Shipment[]): string {
        const all = list.map((sale) => locomotiveName(sale.locomotiveId))
        return all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : (all[0] ?? '')
    }

    function soldText(sale: Shipment): string {
        return `${sale.plan.units} sold${sale.kept > 0 ? `, ${sale.kept} kept` : ''}`
    }

    function isHeld(sale: Shipment): boolean {
        return held.includes(sale)
    }
</script>

{#snippet saleButton(sale: Shipment)}
    {@const name = locomotiveName(sale.locomotiveId)}
    {@const holding = isHeld(sale)}
    <button
        type="button"
        class="sale"
        class:held={holding}
        style:--kind={kindColor(sale.locomotiveId, gameSession.kindPalette)}
        aria-pressed={!holding}
        disabled={gameSession.busy}
        onclick={() => gameSession.toggleHold(sale.locomotiveId)}
        aria-label={holding
            ? `Sell ${name}, now held back`
            : `Hold back ${name}, now selling ${sale.plan.units}: ${orderEffect(sale.plan)}, for $${sale.income}`}
    >
        <span class="what">
            <span class="name">{name}</span>
            {#if holding}
                <span class="change"
                    ><SaleDie face={sale.plan.face} size={23} faded />{units(sale.available)} kept</span
                >
            {:else}
                <span class="change"
                    ><DieChange plan={sale.plan} size={23} separated />{units(
                        sale.plan.units
                    )}</span
                >
                {#if sale.kept > 0}<span class="kept">{units(sale.kept)} kept</span>{/if}
            {/if}
        </span>
        <span class="tag">
            {#if holding}Hold{:else}<span class="px">+${sale.income}</span>{/if}
        </span>
    </button>
{/snippet}

<section class="sell-stage" aria-label="Selling">
    <StatusLine />
    <div class="band">
        {#if view === SellView.Turn || seller === undefined}
            <span class="title">Sell your locomotives</span>
        {:else}
            <span class="title"
                ><span class="seller"><PlayerChip playerId={seller} size={24} /></span
                >{gameSession.getPlayerName(seller)} is selling now</span
            >
        {/if}
        <span class="funds">You have <b class="px">${cash}</b></span>
    </div>
    <div class="columns">
        <div class="column" role="group" aria-labelledby="{uid}-sell">
            <h3 class="head" id="{uid}-sell">Sell</h3>
            {#if view === SellView.Turn}
                <div class="buttons">
                    {#each sales.filter((sale) => !isHeld(sale)) as sale (sale.locomotiveId)}
                        {@render saleButton(sale)}
                    {:else}
                        <span class="empty">Nothing to sell: all held</span>
                    {/each}
                </div>
            {:else if view === SellView.Auto}
                <div class="message auto">
                    <b
                        >Your {names(sales)}
                        {sales.length === 1 ? 'sells' : 'sell'} automatically on your
                        <span class="nowrap">turn · <span class="px">+${income}</span></span></b
                    >
                    {#each sales as sale (sale.locomotiveId)}
                        <span class="change"
                            ><DieChange plan={sale.plan} size={23} separated />{units(
                                sale.plan.units
                            )}</span
                        >
                    {/each}
                </div>
            {:else}
                <div class="message">
                    <b
                        >{view === SellView.Pass
                            ? 'Nothing you can sell this round'
                            : 'Nothing you can sell: your turn is passed'}</b
                    >
                    {#each gameSession.unsellable as reason (reason.locomotiveId)}
                        <span class="reason"
                            >{locomotiveName(reason.locomotiveId)}: {REASONS[reason.reason]}</span
                        >
                    {/each}
                </div>
            {/if}
        </div>
        <div class="column" role="group" aria-labelledby="{uid}-hold">
            <h3 class="head" id="{uid}-hold">Hold</h3>
            <div class="buttons">
                {#each held as sale (sale.locomotiveId)}
                    {@render saleButton(sale)}
                {:else}
                    <span class="empty">Nothing held</span>
                {/each}
            </div>
        </div>
        <div class="column bill" role="group" aria-labelledby="{uid}-bill">
            <h3 class="head" id="{uid}-bill">Bill of Sale</h3>
            <ul class="lines">
                {#each sales as sale (sale.locomotiveId)}
                    {@const name = locomotiveName(sale.locomotiveId)}
                    {#if isHeld(sale)}
                        <li class="line held">
                            <SaleDie face={sale.plan.face} size={21} />
                            <span class="text">{name} · {sale.available} kept</span>
                            <span class="leader"></span>
                            <span class="amount">Hold</span>
                        </li>
                    {:else}
                        <li
                            class="line sold"
                            style:--kind={kindColor(sale.locomotiveId, gameSession.kindPalette)}
                        >
                            <DieChange plan={sale.plan} size={21} />
                            <span class="text">{name} · {soldText(sale)}</span>
                            <span class="leader"></span>
                            <span class="amount px">+${sale.income}</span>
                        </li>
                    {/if}
                {:else}
                    <li class="line empty">Nothing to sell</li>
                {/each}
            </ul>
            <div class="total">
                <span>Total</span><span class="px">+${income}</span>
                <span class="balance-inline">Balance <span class="px">${cash + income}</span></span>
            </div>
            <div class="balance"><span>Balance</span><span class="px">${cash + income}</span></div>
            <div class="go">
                {#if view === SellView.Turn}
                    {#if sold.length > 0}
                        <ConfirmButton
                            label="Sell ·"
                            amount="+${income}"
                            onclick={() => gameSession.ship(gameSession.plannedShipments)}
                        />
                    {:else}
                        <ConfirmButton
                            label="Hold everything · pass"
                            light
                            onclick={() => gameSession.ship([])}
                        />
                    {/if}
                {:else if view === SellView.Pass}
                    <ConfirmButton
                        label="Done · pass"
                        onclick={() => gameSession.finishExpanding()}
                    />
                {:else if view === SellView.Auto}
                    <span class="wait">Sells on your turn</span>
                {:else}
                    <span class="wait blank" aria-hidden="true">&nbsp;</span>
                {/if}
            </div>
        </div>
        <div class="check" class:blank={view === SellView.Nothing || view === SellView.Pass}>
            {#if view === SellView.Turn}
                <label class="auto-ship">
                    <input
                        type="checkbox"
                        checked={gameSession.saleAutoShip}
                        disabled={gameSession.busy}
                        onchange={(event) =>
                            gameSession.setSaleAutoShip(event.currentTarget.checked)}
                    />
                    {AUTO_SELL}
                </label>
            {:else if view === SellView.Auto}
                <label class="auto-ship locked">
                    <input type="checkbox" checked disabled />
                    <span>{AUTO_SELL} <span class="lock">· change on your turn</span></span>
                </label>
            {:else}
                <span class="auto-ship" aria-hidden="true">&nbsp;</span>
            {/if}
        </div>
    </div>
</section>

<style>
    .sell-stage {
        display: flex;
        flex-direction: column;
        height: 365px;
        overflow: hidden;
        border-radius: 10px;
        color: #232d36;
        font-family: 'LW Baskerville', Georgia, serif;
    }

    .px {
        font-family: 'LW Abril', Georgia, serif;
        font-weight: 400;
        letter-spacing: 0.01em;
    }

    .band {
        display: flex;
        flex: none;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 4px 16px;
        min-height: 44px;
        padding: 8px 14px;
        background: #25303a;
        color: #e9eef2;
    }

    .title {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 17px;
        font-weight: 700;
    }

    .seller {
        display: inline-flex;
        align-self: center;
        border-radius: 50%;
        box-shadow: 0 0 0 2px #e9eef2;
    }

    .funds {
        color: #b9c7d3;
        font-size: 14px;
    }

    .funds .px {
        color: #e9eef2;
        font-size: 18px;
    }

    .columns {
        display: grid;
        flex: 1;
        grid-template-columns: 1fr 1fr 1fr;
        grid-template-rows: minmax(0, 1fr) auto;
        min-height: 0;
    }

    .column {
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
        min-height: 0;
        padding: 10px 14px 4px;
    }

    .column + .column {
        border-left: 1px solid #c8d3dc;
    }

    .head {
        margin: 0;
        color: #46596b;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.1em;
        text-transform: uppercase;
    }

    .buttons {
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-height: 0;
        overflow-y: auto;
        padding-bottom: 2px;
    }

    .sale {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        min-height: 58px;
        border: 2px solid rgba(22, 20, 15, 0.45);
        border-radius: 12px;
        padding: 5px 8px 5px 14px;
        background: var(--kind);
        box-shadow: 0 2px 0 rgba(16, 28, 40, 0.28);
        color: #16140f;
        font-family: inherit;
        text-align: left;
    }

    .sale.held {
        border-color: #5d6f7f;
        background: #f7f9fb;
        box-shadow: none;
        color: #46596b;
    }

    .what {
        display: flex;
        flex-direction: column;
        min-width: 0;
        line-height: 1.2;
    }

    .name {
        font-size: 17px;
        font-weight: 700;
        white-space: nowrap;
    }

    .change {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        font-size: 14px;
        font-weight: 700;
        white-space: nowrap;
    }

    .held .change {
        font-weight: 400;
    }

    .kept {
        margin-top: 1px;
        font-size: 12px;
        font-style: italic;
        font-weight: 400;
    }

    .tag {
        display: inline-flex;
        flex: none;
        align-items: center;
        justify-content: center;
        min-width: 60px;
        height: 42px;
        border: 2px solid #232d36;
        border-radius: 999px;
        padding: 0 10px;
        background: #f7f9fb;
        font-weight: 700;
    }

    .tag .px {
        font-size: 21px;
    }

    .held .tag {
        border-color: #5d6f7f;
        background: #fff;
        color: #46596b;
        font-size: 15px;
    }

    @media (hover: hover) {
        .sale:hover:not(:disabled) {
            filter: brightness(1.05);
        }
    }

    .empty {
        display: flex;
        align-items: center;
        min-height: 58px;
        color: #6f8291;
        font-size: 14px;
        font-style: italic;
    }

    .message {
        display: flex;
        flex-direction: column;
        gap: 2px;
        border-left: 4px solid #25303a;
        border-radius: 6px;
        padding: 8px 12px;
        background: #f7f9fb;
    }

    .message b {
        font-size: 17px;
        line-height: 1.25;
    }

    .message.auto {
        gap: 6px;
    }

    .message.auto b {
        font-size: 16px;
        line-height: 1.3;
    }

    .message.auto b .px {
        font-size: 19px;
    }

    .nowrap {
        white-space: nowrap;
    }

    .reason {
        color: #46596b;
        font-size: 14px;
    }

    .bill {
        grid-column: 3;
        grid-row: 1 / 3;
        gap: 2px;
        padding: 10px 14px 12px;
        background: #f7f9fb;
    }

    .bill .head {
        margin-bottom: 2px;
        border-bottom: 1px solid #b7c5cf;
        padding-bottom: 4px;
    }

    .lines {
        flex: 1;
        min-height: 0;
        margin: 0;
        padding: 0;
        overflow-y: auto;
        list-style: none;
    }

    /* A line too long for the column wraps its text rather than hiding any of it. */
    .line {
        display: flex;
        align-items: center;
        gap: 6px;
        min-height: 27px;
        margin: 0 0 2px;
        border-radius: 7px;
        padding: 1px 8px;
        font-size: 15px;
    }

    .line.sold {
        background: var(--kind);
        box-shadow: inset 0 0 0 1.5px rgba(22, 20, 15, 0.4);
        color: #16140f;
    }

    .line.held .text,
    .line.held .amount {
        color: #5d6f7f;
    }

    .line.empty {
        color: #6f8291;
        font-style: italic;
    }

    .text {
        min-width: 0;
        line-height: 1.15;
    }

    .leader {
        flex: 1;
        min-width: 6px;
        border-bottom: 1.5px dotted #9aabb8;
    }

    .sold .leader {
        border-bottom-color: rgba(22, 20, 15, 0.45);
    }

    .amount {
        flex: none;
        font-weight: 700;
    }

    .amount.px {
        font-size: 19px;
    }

    .total {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        margin-top: 4px;
        border-top: 3px double #232d36;
        padding-top: 6px;
        font-weight: 700;
    }

    .total .px {
        font-size: 23px;
    }

    .balance-inline {
        display: none;
    }

    .balance {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        color: #46596b;
        font-size: 14px;
    }

    .balance .px {
        color: #232d36;
        font-size: 19px;
    }

    .go {
        margin-top: 8px;
        min-height: 44px;
    }

    .go :global(.confirm) {
        min-height: 44px;
        border: 2px solid #25303a;
        padding: 0 22px;
        font-size: 16px;
        white-space: nowrap;
    }

    .go :global(.confirm .px) {
        font-size: 19px;
    }

    .wait {
        display: inline-flex;
        align-items: center;
        min-height: 44px;
        color: #46596b;
        font-size: 15px;
        font-style: italic;
    }

    .blank {
        visibility: hidden;
    }

    .check {
        grid-column: 1 / 3;
        grid-row: 2;
        padding: 0 14px 6px;
    }

    .auto-ship {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-height: 40px;
        font-size: 14px;
        cursor: pointer;
    }

    .auto-ship input {
        flex: none;
        width: 18px;
        height: 18px;
        margin: 0;
        border: 1.5px solid #46596b;
        border-radius: 3px;
        background: #fff;
        color: #25303a;
        appearance: none;
        cursor: inherit;
    }

    /* The platform's checkbox styles fill a ticked box with its text colour. */
    .auto-ship input:checked {
        border-color: #25303a;
        background: #25303a center / 75% no-repeat
            url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='M2 6.4 4.9 9.2 10 3' fill='none' stroke='%23f7f9fb' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
    }

    .auto-ship input:focus-visible {
        outline: 2px solid #25303a;
        outline-offset: 2px;
    }

    /* Ticked, greyed and locked while someone else sells. */
    .auto-ship.locked {
        color: #5d6b78;
        cursor: default;
    }

    .locked input:checked {
        border-color: #8a97a3;
        background-color: #8a97a3;
        color: #8a97a3;
    }

    .lock {
        margin-left: 2px;
        font-style: italic;
    }

    /* A narrow panel (phones and tablets): the columns stack, SELL, HOLD, then the Bill of Sale
       with its confirm kept in view, and the checkbox row last. */
    @container lw-action (width < 56rem) {
        .sell-stage {
            height: auto;
            overflow: visible;
        }

        .band {
            min-height: 40px;
            padding: 8px 10px;
        }

        .title {
            font-size: 16px;
        }

        .funds {
            font-size: 13px;
        }

        .funds .px {
            font-size: 17px;
        }

        .columns {
            display: block;
        }

        .column {
            gap: 5px;
            padding: 6px 8px 4px;
        }

        .column + .column {
            border-top: 1px solid #c8d3dc;
            border-left: 0;
        }

        .buttons {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
            gap: 6px;
            overflow: visible;
        }

        .sale {
            gap: 3px;
            min-height: 54px;
            padding: 3px 4px 3px 7px;
        }

        .name {
            font-size: 15px;
        }

        .change {
            gap: 5px;
            font-size: 12px;
        }

        .tag {
            min-width: 42px;
            height: 38px;
            padding: 0 5px;
        }

        .tag .px {
            font-size: 17px;
        }

        .held .tag {
            font-size: 13px;
        }

        .empty {
            grid-column: 1 / -1;
            min-height: 54px;
            font-size: 13px;
        }

        .message {
            padding: 6px 10px;
        }

        .message b {
            font-size: 16px;
        }

        .message.auto b {
            font-size: 15px;
        }

        /* The Bill of Sale just below shows each automatic sale's die change. */
        .message.auto .change {
            display: none;
        }

        .bill {
            padding: 6px 12px;
        }

        .lines {
            min-height: 84px;
            overflow: visible;
        }

        .line {
            min-height: 26px;
        }

        .total {
            justify-content: flex-start;
            gap: 10px;
        }

        .total .px {
            font-size: 21px;
        }

        .balance-inline {
            display: inline;
            margin-left: auto;
            color: #46596b;
            font-size: 14px;
            font-weight: 400;
        }

        .balance-inline .px {
            color: #232d36;
            font-size: 19px;
        }

        .balance {
            display: none;
        }

        .go {
            position: sticky;
            bottom: 0;
            margin-top: 6px;
            padding: 4px 0;
            background: #f7f9fb;
        }

        .go :global(.confirm) {
            min-height: 48px;
        }

        .check {
            border-top: 1px solid #c8d3dc;
            padding: 0 10px 2px;
        }

        .check.blank {
            display: none;
        }

        .auto-ship {
            min-height: 44px;
            font-size: 13.5px;
            line-height: 1.25;
        }

        .auto-ship input {
            width: 24px;
            height: 24px;
        }
    }
</style>
