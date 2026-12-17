<script lang="ts">
    import {
        MachineState,
        NoSaleReason,
        faceAfterSale,
        generationExists,
        locomotiveData,
        type LocomotiveSpace
    } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { SellView } from '$lib/model/session.svelte.js'
    import { orderEffect } from '$lib/utils/describeAction.js'
    import { locomotiveName } from '$lib/utils/locomotives.js'
    import { WERK_SLIDE_CLASS } from '$lib/animators/werksSlide.js'
    import { stripLayout } from '$lib/utils/boardLayout.js'
    import KindTile from './KindTile.svelte'
    import OrdersStrip, { type SaleMarkView } from './OrdersStrip.svelte'
    import WerkTile, { type WerkTag } from './WerkTile.svelte'

    // One locomotive's row: its tile with the cards left as ×n, its order strip, its three prices (the one
    // the step uses in bold), the action column and a werk cell per seat in Player Order. The
    // action column holds the viewer's choices on this row in their own turn and is empty, but
    // kept, otherwise. Every figure and every choice comes from the session's engine views.
    //
    // On a phone (`phone`) the row keeps one line in a narrower grid: the tile, the dice packed
    // against the Customer Base, the one price the step uses, a werk column per seat and the
    // action. A locomotive whose generation is not on the board is a short row: its tile, its
    // Initial Orders die if it holds one, "not developed" (or "obsolete" once retired) and its
    // develop cost.
    let {
        space,
        index,
        phone = false
    }: { space: LocomotiveSpace; index: number; phone?: boolean } = $props()

    const gameSession = getGameSession()

    const id = $derived(space.locomotiveId)
    const locomotive = $derived(locomotiveData(id))
    const name = $derived(locomotiveName(id))
    const me = $derived(gameSession.myPlayerId)

    const cells = $derived(
        gameSession.werksOrder.map((playerId) => ({
            playerId,
            plant: gameSession.boardState.findPlayerState(playerId)?.plant(id)
        }))
    )
    const myPlant = $derived(cells.find((cell) => cell.playerId === me)?.plant)

    // Drawn pale until it holds a die or a werk.
    const inPlay = $derived(
        space.initialOrder !== undefined ||
            space.existingOrders.length > 0 ||
            space.customerBase.length > 0 ||
            cells.some((cell) => cell.plant !== undefined)
    )

    // On a phone: whether the generation is on the board (the engine's test), and if not, whether
    // it was developed and has since retired.
    const exists = $derived(generationExists(space))
    const retired = $derived(
        !exists && gameSession.boardState.players.some((player) => player.developed.includes(id))
    )
    const compact = $derived(phone && !exists)

    const machineState = $derived(gameSession.gameState.machineState)
    // The price the step uses: DEV in Development, UNIT in Capacity, INC in Production.
    const phasePrice = $derived(
        gameSession.isViewingHistory || gameSession.gameState.result
            ? -1
            : machineState === MachineState.Developing
              ? 0
              : machineState === MachineState.ExpandingCapacity
                ? 1
                : machineState === MachineState.Shipping
                  ? 2
                  : -1
    )
    const prices = $derived([
        { label: 'Develop', value: locomotive.developmentCost },
        { label: 'Unit', value: locomotive.productionCost },
        { label: 'Income', value: locomotive.income }
    ])

    // Locomotive Development
    const developing = $derived(gameSession.developLines.length > 0)
    const developLine = $derived(gameSession.developLines.find((line) => line.locomotiveId === id))
    const chosen = $derived(gameSession.chosenLocomotive === id)
    const short = $derived(
        gameSession.developShort?.locomotiveId === id ? gameSession.developShort : undefined
    )
    // A short row the viewer can develop now lights up: its tile in full colour, its cost bold.
    const lit = $derived(gameSession.myLiveTurn && developing && !!developLine?.affordable)

    // The phone's one price: the develop cost on a short row, else the step's price, the unit
    // price outside the three steps.
    const onePrice = $derived(compact ? prices[0] : (prices[phasePrice] ?? prices[1]))

    // Production Capacity
    const planning = $derived(gameSession.expanding && gameSession.sellView !== SellView.Pass)
    const buy = $derived(gameSession.buyOptions.find((option) => option.step.locomotiveId === id))
    const upgrading = $derived(gameSession.upgradeFrom !== undefined)
    const movingFrom = $derived(gameSession.upgradeFrom === id)
    const into = $derived(
        gameSession.upgradeTargets.find((option) => option.step.locomotiveId === id)
    )
    const canUpgrade = $derived(gameSession.upgradeSources.includes(id))
    const upgradePossible = $derived(
        gameSession.upgradeOptions.some((option) => option.step.from === id && option.possible)
    )
    const bought = $derived(
        gameSession.invoice.some((line) => line.step.locomotiveId === id && !line.step.from)
    )
    // The plan's units stay on the werks until it is sent, also once a Buy and Ship turn has gone
    // on to selling with nothing to sell (where the buy and upgrade choices are gone).
    const plannedUnits = $derived(
        gameSession.expanding ? gameSession.plannedUnits.get(id) : undefined
    )

    // Production
    const sellView = $derived(gameSession.sellView)
    const selling = $derived(sellView === SellView.Turn)
    const shipment = $derived(
        selling
            ? gameSession.shipmentOf(id)
            : sellView === SellView.Auto
              ? gameSession.autoSales.find((sale) => sale.locomotiveId === id)
              : undefined
    )
    const held = $derived(selling && gameSession.held.includes(id))
    const noSale = $derived(
        selling || sellView === SellView.Pass || sellView === SellView.Nothing
            ? gameSession.noSales.find((reason) => reason.locomotiveId === id)
            : undefined
    )
    const saleMark: SaleMarkView | undefined = $derived.by(() => {
        if (!shipment || held) {
            return undefined
        }
        const slot = space.existingOrders.indexOf(shipment.plan.face)
        if (slot < 0) {
            return undefined
        }
        const after = faceAfterSale(shipment.plan)
        return after === undefined
            ? { slot, mark: '✓', spoken: 'which fills', lands: shipment.plan.face }
            : { slot, mark: `→${after}`, spoken: `which drops to ${after}` }
    })

    // While the viewer acts, rows with nothing for them dim.
    const dim = $derived.by(() => {
        if (!gameSession.myLiveTurn) {
            return false
        }
        if (developing) {
            return !(developLine?.affordable || short)
        }
        if (planning) {
            return upgrading ? !(movingFrom || into) : !buy
        }
        if (selling || sellView === SellView.Pass) {
            return myPlant === undefined
        }
        return false
    })

    type WerkView = {
        units?: number
        label: string
        tag?: WerkTag
        ring?: boolean
        lifted?: boolean
    }

    // How a werk shows: its units left to sell, or while the viewer plans or sells, their own
    // werk's planned units and the change. On a phone the ring alone marks a planned change: its
    // tags (+n, −n, n sold) are left out, and only a seat's settled sold count stays.
    function werkView(playerId: string, units: number, shipped: number): WerkView {
        const label = `${units} unit${units === 1 ? '' : 's'}${shipped > 0 ? `, ${shipped} sold` : ''}`
        const settled: WerkView = {
            units: units - shipped,
            label,
            tag: shipped > 0 ? { text: `${shipped} sold`, grey: true } : undefined
        }
        if (playerId !== me) {
            return settled
        }
        if (plannedUnits !== undefined) {
            const change = plannedUnits - units
            return {
                units: plannedUnits,
                label: `${label}, ${plannedUnits} once bought`,
                tag:
                    change === 0 || phone
                        ? undefined
                        : { text: change > 0 ? `+${change}` : `−${-change}`, grey: change < 0 },
                ring: change !== 0,
                lifted: movingFrom
            }
        }
        if (shipment && !held) {
            return {
                ...settled,
                label: `${label}, selling ${shipment.plan.units}`,
                tag: phone ? undefined : { text: `${shipment.plan.units} sold` },
                ring: true
            }
        }
        return settled
    }
</script>

{#snippet action()}
    {#if gameSession.myLiveTurn}
        {#if developing}
            {#if developLine?.affordable}
                <button
                    type="button"
                    class="act"
                    class:sel={chosen}
                    aria-pressed={chosen}
                    disabled={!gameSession.canAct}
                    onclick={() => gameSession.chooseLocomotive(id)}
                    aria-label="Develop {name} for ${developLine.cost}"
                    ><span>Develop</span>{#if !phone}<span class="n">${developLine.cost}</span
                        >{/if}</button
                >
            {:else if short}
                <span
                    class="note"
                    role="note"
                    aria-label="{name}: ${short.cost}, you have ${gameSession.myCash}"
                    >{phone ? '' : `$${short.cost} · `}${short.short} short</span
                >
            {/if}
        {:else if planning}
            {#if upgrading}
                {#if movingFrom}
                    <button
                        type="button"
                        class="act lift"
                        disabled={!gameSession.canAct}
                        onclick={() => gameSession.cancelUpgrade()}
                        aria-label="Stop upgrading from {name}"
                        >{#if phone}<span aria-hidden="true">✕</span><span>From</span>{:else}<span
                                >Moving 1</span
                            ><span aria-hidden="true">✕</span>{/if}</button
                    >
                {:else if into}
                    <button
                        type="button"
                        class="act into"
                        disabled={!gameSession.canAct || !into.possible}
                        onclick={() => gameSession.planStep(into.step)}
                        aria-label="Upgrade 1 {locomotiveName(
                            gameSession.upgradeFrom ?? id
                        )} to {name} · ${into.cost}"><span class="n">+${into.cost}</span></button
                    >
                {/if}
            {:else if buy}
                <button
                    type="button"
                    class="act buy"
                    class:sel={bought}
                    disabled={!gameSession.canAct || !buy.possible}
                    onclick={() => gameSession.planStep(buy.step)}
                    aria-label="Buy 1 {name} · ${buy.cost}"
                    ><span>+1</span>{#if !phone}<span class="n">${buy.cost}</span>{/if}</button
                >
                {#if canUpgrade}
                    <button
                        type="button"
                        class="act up"
                        disabled={!gameSession.canAct || !upgradePossible}
                        onclick={() => gameSession.pickUpgradeFrom(id)}
                        aria-label="Upgrade from {name}">↑</button
                    >
                {/if}
            {/if}
        {:else if selling && shipment}
            <button
                type="button"
                class="act sale"
                class:sel={!held}
                class:hold={held}
                aria-pressed={!held}
                disabled={!gameSession.canAct}
                onclick={() => gameSession.toggleHold(id)}
                aria-label={held
                    ? `Sell ${name}, now held back`
                    : `Hold back ${name}, now selling ${shipment.plan.units}: ${orderEffect(shipment.plan)}, for $${shipment.income}`}
                >{#if phone}<span
                        >{held
                            ? 'Hold'
                            : `Sell ${shipment.plan.units} · +$${shipment.income}`}</span
                    >{:else}<span>{held ? 'Hold' : `Sell ${shipment.plan.units}`}</span><span
                        class="n">+${shipment.income}</span
                    >{/if}</button
            >
        {:else if noSale}
            {@render noSaleNote(noSale.reason)}
        {/if}
    {:else if noSale}
        {@render noSaleNote(noSale.reason)}
    {/if}
{/snippet}

{#snippet noSaleNote(reason: NoSaleReason)}
    <span class="note">{reason === NoSaleReason.AllSold ? 'All sold' : 'No open orders'}</span>
{/snippet}

<div
    id="lw-row-{id}"
    class="row"
    class:future={phone ? compact : !inPlay}
    class:compact
    class:lit={compact && lit}
    class:moving={movingFrom}
    class:dim
    class:chosen
    role="group"
    aria-label={name}
>
    <div class="id">
        <span class="tile">
            <KindTile locomotiveId={id} pale={phone ? compact && !lit : !inPlay} plate />
            <span
                class="cards"
                class:none={space.cards === 0}
                role="img"
                aria-label="{space.cards} cards left">×{space.cards}</span
            >
        </span>
    </div>
    <div class="orders">
        {#if !compact || space.initialOrder !== undefined || gameSession.chosenRollsFor === id}
            <OrdersStrip
                {space}
                {index}
                layout={stripLayout(phone)}
                rolls={gameSession.chosenRollsFor === id}
                sale={saleMark}
            />
        {/if}
        {#if compact}<span class="status">{retired ? 'obsolete' : 'not developed'}</span>{/if}
    </div>
    {#if phone}
        <div class="prices one">
            <span class:now={!compact || lit} aria-label="{onePrice.label} ${onePrice.value}"
                >${onePrice.value}</span
            >
        </div>
    {:else}
        <div class="prices">
            {#each prices as price, column (price.label)}
                <span
                    class:now={phasePrice === column}
                    class:lit={(column === 0 && chosen) || (column === 1 && bought)}
                    aria-label="{price.label} ${price.value}">${price.value}</span
                >
            {/each}
        </div>
    {/if}
    <div class="action">{@render action()}</div>
    <div class="seats" data-seat-columns>
        {#each cells as cell (cell.playerId)}
            <div
                class="seat"
                class:me={cell.playerId === me}
                class:vacant={!cell.plant && !(cell.playerId === me && chosen)}
            >
                {#if cell.plant}
                    <span class={WERK_SLIDE_CLASS} data-player={cell.playerId}>
                        <WerkTile
                            playerId={cell.playerId}
                            locomotiveId={id}
                            {...werkView(cell.playerId, cell.plant.units, cell.plant.shipped)}
                        />
                    </span>
                {:else if cell.playerId === me && chosen}
                    <WerkTile
                        playerId={cell.playerId}
                        locomotiveId={id}
                        label="the werk this development builds"
                        striped
                    />
                {/if}
            </div>
        {/each}
    </div>
</div>

<style>
    /* Desktop and tablet: one line in the board's grid, ruled as the board rules its page. The
       column widths, the row height and the rulings come from the board, which sets them for the
       layout. */
    .row {
        display: grid;
        grid-template-columns:
            var(--lw-c-id) var(--lw-c-orders) var(--lw-c-prices) var(--lw-c-act)
            minmax(0, 1fr);
        grid-template-areas: 'id orders prices action seats';
        height: var(--lw-row-height);
        border-bottom: var(--lw-feint);
        background: var(--lw-order-rules);
    }

    .row > * + * {
        border-left: var(--lw-feint);
    }

    .row > .prices {
        border-left: var(--lw-rule);
    }

    /* Drawn, not a border, so the seat columns keep their width. */
    .row > .seats {
        border-left: 0;
        background: var(--lw-rule-drawn);
    }

    .id {
        grid-area: id;
        display: flex;
        align-items: center;
        gap: 5px;
        padding-left: 8px;
    }

    /* The cards left to develop: a light ×n tag on the tile's top-right corner (the kind's shape
       keeps the bottom-right), muted at ×0. Light, so it never reads as the Customer Base's dark
       ×n. */
    .tile {
        position: relative;
        display: inline-flex;
    }

    .cards {
        position: absolute;
        top: -6px;
        right: -8px;
        z-index: 1;
        height: 13px;
        padding: 0 3px;
        border-radius: 7px;
        background: var(--lw-raised);
        box-shadow: inset 0 0 0 1px var(--lw-line);
        color: var(--lw-ink);
        font-family: var(--lw-figures);
        font-size: 10px;
        font-weight: 700;
        line-height: 13px;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    .cards.none {
        color: var(--lw-faint);
        font-weight: 400;
    }

    .orders {
        grid-area: orders;
        display: flex;
        align-items: center;
    }

    /* The figures in Roboto Condensed bold, in blue-black ink sunk into the paper; the price the
       step uses in full ink, the others quieter. */
    .prices {
        grid-area: prices;
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        align-items: center;
        color: var(--lw-soft);
        font-family: var(--lw-figures);
        font-size: var(--lw-price-font);
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        text-align: center;
    }

    .prices span {
        margin: 0 2px;
        border-radius: 999px;
        padding: 1px 0;
    }

    .prices .now {
        color: var(--lw-ink);
        text-shadow: 0 0 0.5px #1a2e4f88;
    }

    .prices .lit {
        background: var(--lw-gold-fill);
        box-shadow: inset 0 0 0 1.5px var(--lw-gold);
    }

    .action {
        grid-area: action;
        display: flex;
        align-items: center;
        gap: 4px;
        min-width: 0;
        padding: 0 6px 0 2px;
    }

    /* A choice: a brass-edged slip on the paper, filled brass once chosen; ↑ a solid ink key;
       an upgrade target dashed. */
    .act {
        display: flex;
        flex: 1;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        height: var(--lw-act-height);
        border: 1.5px solid var(--lw-gold);
        border-radius: 5px;
        padding: 0 8px;
        background: var(--lw-raised);
        color: var(--lw-ink);
        font-family: var(--lw-words);
        font-size: 13.5px;
        font-weight: 600;
        white-space: nowrap;
        cursor: pointer;
    }

    .act .n {
        font-family: var(--lw-figures);
        font-size: 16px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }

    .act:active:not(:disabled) {
        transform: translateY(1px);
    }

    .act:disabled {
        cursor: default;
        opacity: 0.45;
    }

    .act.sel {
        background: var(--lw-gold-fill);
    }

    .act.buy {
        flex: 0 0 auto;
        min-width: 70px;
    }

    .act.up {
        flex: 0 0 var(--lw-act-height);
        justify-content: center;
        padding: 0;
        border-color: var(--lw-ink);
        background: var(--lw-ink);
        color: var(--lw-on-ink);
        font-size: 16px;
        font-weight: 700;
    }

    .act.into {
        border-style: dashed;
        background: var(--lw-gold-fill);
    }

    .act.lift {
        background: var(--lw-gold);
        color: var(--lw-on-gold);
    }

    .act.hold {
        border-color: var(--lw-line);
        background: var(--lw-paper);
        color: var(--lw-soft);
    }

    .note {
        overflow: hidden;
        color: var(--lw-soft);
        font-size: 13.5px;
        font-style: italic;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .seats {
        grid-area: seats;
        display: grid;
        grid-template-columns: repeat(var(--lw-seats), minmax(0, 1fr));
        height: 100%;
    }

    .seat {
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .seat + .seat {
        border-left: var(--lw-feint);
    }

    .seat.me {
        background: var(--lw-mine);
    }

    .seat > span {
        display: inline-flex;
    }

    /* Tablet and phone: +1 drops its cost (the Unit price beside it is bold), so it and ↑ keep
       the same widths in every row. */
    @container lw-table (width < 860px) {
        .act {
            padding: 0 6px;
        }

        .act.buy {
            flex: 1 1 0;
            justify-content: center;
            min-width: 0;
        }

        .act.buy .n {
            display: none;
        }
    }

    /* Not yet in play: pale, with nothing but its faded tile and prices, the step's own price
       still in ink. */
    .future .prices span:not(.now) {
        color: var(--lw-faint);
    }

    /* While the viewer acts, rows with nothing for them dim; their own werks stay clear. */
    .dim > .id,
    .dim > .orders,
    .dim > .prices,
    .dim .seat:not(.me) {
        opacity: 0.45;
    }

    /* Phone: one line in the board's narrower grid (its columns are the board's), tile 32, the
       dice, one price 34 (its condensed figures leave the book's cover room), a werk column per
       seat (124 in all, the viewer's tinted) and the action 72, the werk and action columns
       giving way on a narrower phone so the dice keep their places; rows 44 px, a short row
       30 px. */
    @container lw-table (width < 520px) {
        .row {
            grid-template-columns: var(--lw-phone-columns);
            grid-template-areas: 'id orders prices seats action';
            align-items: center;
            column-gap: var(--lw-phone-gap);
            height: 44px;
            padding: 0 2px 0 3px;
            background: none;
        }

        /* A phone rules only the seat columns: the red double rule before them and a feint line
           between them, and not on a row whose generation is not on the board. */
        .row > * + *,
        .row > .prices {
            border-left: 0;
        }

        /* Sized by the grid; the viewer's werk reads its width. */
        .row > .seats {
            align-self: stretch;
            container-type: inline-size;
        }

        .compact > .seats {
            background: none;
        }

        .compact .seat + .seat {
            border-left: 0;
        }

        .row.compact {
            --lw-tile-size: 22px;
            --lw-strip-height: 28px;
            height: 30px;
        }

        .id {
            padding-left: 0;
        }

        .orders {
            gap: 5px;
            min-width: 0;
        }

        /* It may run on under the price, which sits at the right of its column. */
        .status {
            flex: none;
            color: var(--lw-faint);
            font-size: 11px;
            letter-spacing: -0.01em;
            white-space: nowrap;
        }

        .prices.one {
            display: block;
            padding-right: 4px;
            text-align: right;
        }

        .prices.one span {
            margin: 0;
            padding: 0;
            font-size: 16px;
        }

        .compact .prices.one span {
            font-size: 14px;
        }

        .compact.lit .prices.one span {
            color: var(--lw-ink);
            font-size: 15px;
            font-weight: 700;
        }

        .seat:not(.me) {
            --lw-werk-width: min(20px, 100cqi / var(--lw-seats));
            --lw-werk-height: 18px;
            --lw-werk-font: 12px;
        }

        /* Larger, but never wider than a seat's column (the seats share the werk columns). */
        .seat.me {
            --lw-werk-width: min(28px, calc(100cqi / var(--lw-seats) - 2px));
            --lw-werk-height: 24px;
            --lw-werk-font: 16px;
        }

        .compact .seat.me {
            background: none;
        }

        /* What a seat has sold stays, as a small grey tag under its chip, so a werk that sold out
           does not read as none. */
        .seat :global(.tag.grey) {
            top: auto;
            right: auto;
            bottom: -10px;
            left: 50%;
            height: 12px;
            padding: 0 3px;
            font-size: 9.5px;
            line-height: 12px;
            transform: translateX(-50%);
        }

        .action {
            justify-content: flex-end;
            gap: 3px;
            padding: 0;
        }

        .act {
            justify-content: center;
            gap: 3px;
            height: 34px;
            padding: 0 4px;
            font-size: 14px;
        }

        .act.up {
            flex: 0 0 30px;
        }

        .act.into {
            font-size: 13px;
        }

        .act .n {
            font-size: inherit;
        }

        .compact .act {
            height: 26px;
            font-size: 13px;
        }

        /* Upgrading: the row it moves from turns gold, its button a plain "✕ From". */
        .row.moving {
            background: var(--lw-gold-fill);
            box-shadow: inset 3px 0 0 var(--lw-gold);
        }

        .act.lift {
            background: var(--lw-raised);
            color: var(--lw-ink);
        }

        /* A sale's button or a note may run on to the left, over the werk columns' margin. */
        .act.sale {
            flex: none;
            padding: 0 4px;
            font-size: 13px;
        }

        .note {
            flex: none;
            overflow: visible;
            font-size: 11.5px;
        }
    }
</style>
