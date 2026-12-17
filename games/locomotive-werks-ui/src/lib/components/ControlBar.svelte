<script lang="ts">
    import { MachineState, PhaseName, type LocomotiveId } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { SellView } from '$lib/model/session.svelte.js'
    import type { CapacityStep } from '$lib/model/selection.js'
    import { locomotiveName } from '$lib/utils/locomotives.js'
    import { OrderMark } from '$lib/utils/sellingOrder.js'
    import ConfirmButton from './ConfirmButton.svelte'
    import KindTile from './board/KindTile.svelte'

    // The slim bar on the desk above the board, at every width: the round and its
    // steps, one line saying whose turn it is and what it asks, the plan so far as chips, and at
    // most two buttons, Undo or the step's other choice, then the confirm. Every choice itself is
    // made on the board; Undo takes a press back.
    const gameSession = getGameSession()

    const state = $derived(gameSession.gameState)
    const machineState = $derived(state.machineState)
    const sellView = $derived(gameSession.sellView)
    const cash = $derived(gameSession.myCash)

    // What the bar offers: the viewer's Development, Capacity or selling turn, Done · pass when a
    // Buy and Ship turn has nothing to sell, or someone else's turn to watch.
    const Mode = {
        Develop: 'develop',
        Capacity: 'capacity',
        Sell: 'sell',
        Pass: 'pass',
        Watch: 'watch'
    } as const
    type Mode = (typeof Mode)[keyof typeof Mode]

    const mode: Mode = $derived(
        gameSession.myLiveTurn && machineState === MachineState.Developing
            ? Mode.Develop
            : sellView === SellView.Pass
              ? Mode.Pass
              : gameSession.expanding
                ? Mode.Capacity
                : sellView === SellView.Turn
                  ? Mode.Sell
                  : Mode.Watch
    )

    const steps = $derived([
        { name: PhaseName.Development, label: 'Develop' },
        gameSession.buyAndShip
            ? { name: PhaseName.CapacityAndFirstShipment, label: 'Capacity & First Sale' }
            : { name: PhaseName.ProductionCapacity, label: 'Capacity' },
        { name: PhaseName.Production, label: 'Production' },
        { name: PhaseName.Taxes, label: 'Taxes' },
        { name: PhaseName.MarketDemands, label: 'Market' }
    ])
    const at = $derived(
        steps.findIndex((step) => step.name === state.phaseManager.currentPhase?.name)
    )

    const undo = $derived(gameSession.undoButton)
    // Development's second button is Develop nothing, so its Undo is the small one in the track.
    const undoInTrack = $derived(mode === Mode.Develop)

    // Locomotive Development
    const chosen = $derived(gameSession.chosenLocomotive)
    const rollsFor = $derived(gameSession.chosenRollsFor)

    // Production Capacity
    const firstSale = $derived(gameSession.buyAndShip && state.sellingRound?.number === 1)
    const spend = $derived(gameSession.plannedSpend)

    function lineName(step: CapacityStep): string {
        return step.from
            ? `Upgrade ${locomotiveName(step.from)} → ${locomotiveName(step.locomotiveId)}`
            : `Buy ${locomotiveName(step.locomotiveId)}`
    }

    // Production
    const sales = $derived(gameSession.shipments)
    const sold = $derived(gameSession.plannedShipments)
    const income = $derived(sold.reduce((sum, sale) => sum + sale.income, 0))
    const AUTO_SELL_ROUND = 'Sell everything automatically this round'
    const AUTO_SELL_PRODUCTION = 'Sell everything automatically for the rest of this Production'

    // Someone else's turn: who acts, what they are doing, and where the viewer stands.
    const actorId = $derived(state.activePlayerIds[0] ?? state.turnManager.currentTurn()?.playerId)
    const doing = $derived(
        machineState === MachineState.Developing
            ? 'is developing'
            : machineState === MachineState.ExpandingCapacity
              ? gameSession.buyAndShip
                  ? 'is buying and selling'
                  : 'is buying and upgrading'
              : machineState === MachineState.Shipping
                ? 'is selling'
                : 'is playing'
    )

    function ordinal(place: number): string {
        const tens = place % 100
        if (tens >= 11 && tens <= 13) return `${place}th`
        return `${place}${['th', 'st', 'nd', 'rd'][place % 10] ?? 'th'}`
    }

    const standing: string = $derived.by(() => {
        if (!gameSession.myPlayerId || gameSession.isViewingHistory) {
            return ''
        }
        if (sellView === SellView.Auto) {
            const total = gameSession.autoSales.reduce((sum, sale) => sum + sale.income, 0)
            return `Yours sells automatically on your turn · +$${total}`
        }
        if (sellView === SellView.Nothing) {
            return 'Nothing you can sell: your turn is passed'
        }
        const waiting = gameSession.waiting
        if (waiting) {
            return waiting.place
                ? waiting.place.next
                    ? 'Your turn is next'
                    : `You're ${ordinal(waiting.place.seat)}`
                : 'No turn left'
        }
        const mine = gameSession.orderStrip.find(
            (entry) => entry.playerId === gameSession.myPlayerId
        )
        return mine?.mark === OrderMark.Next
            ? 'Your turn is next'
            : mine?.mark === OrderMark.Waiting
              ? 'Your turn comes later'
              : ''
    })
</script>

{#snippet tile(locomotiveId: LocomotiveId)}
    <KindTile {locomotiveId} size={20} />
{/snippet}

{#snippet undoControl(small: boolean)}
    {#if undo}
        <span class="undo" class:small>
            <button
                type="button"
                class={small ? 'link' : 'btn ghost'}
                class:live={undo.live}
                disabled={!undo.live}
                onclick={() => gameSession.undo()}>Undo</button
            >{#if undo.block}<span class="why">· {undo.block}</span>{/if}
        </span>
    {/if}
{/snippet}

{#snippet autoSell()}
    <label class="auto" title={mode === Mode.Capacity ? AUTO_SELL_ROUND : AUTO_SELL_PRODUCTION}>
        {#if mode === Mode.Capacity}
            <input
                type="checkbox"
                checked={gameSession.autoShip}
                disabled={!gameSession.canAct}
                aria-label={AUTO_SELL_ROUND}
                onchange={(event) => gameSession.setAutoShip(event.currentTarget.checked)}
            />
        {:else}
            <input
                type="checkbox"
                checked={gameSession.saleAutoShip}
                disabled={!gameSession.canAct}
                aria-label={AUTO_SELL_PRODUCTION}
                onchange={(event) => gameSession.setSaleAutoShip(event.currentTarget.checked)}
            />
        {/if}
        <span aria-hidden="true">Auto-sell</span>
    </label>
{/snippet}

<section class="bar" aria-label="Turn" class:busy={gameSession.busy}>
    <div class="lhs">
        <div class="track">
            <b>Round {state.round()}</b>
            <ol aria-label="Sequence of play">
                {#each steps as step, index (step.name)}
                    <li
                        class:on={index === at}
                        class:done={index < at}
                        aria-current={index === at ? 'step' : undefined}
                    >
                        {step.label}
                    </li>
                {/each}
            </ol>
            {#if gameSession.isViewingHistory}<span class="history">History</span>{/if}
            {#if undoInTrack}{@render undoControl(true)}{/if}
        </div>
        <p class="prompt">
            {#if mode === Mode.Develop}
                Develop a locomotive
                {#if rollsFor !== undefined}
                    <span class="aside warn"
                        >No undo once the die for {locomotiveName(rollsFor)} is rolled.</span
                    >
                {:else}
                    <span class="aside have">· you have <b>${cash}</b></span>
                {/if}
            {:else if mode === Mode.Capacity}
                {#if gameSession.upgradeFrom !== undefined}
                    Move 1 {@render tile(gameSession.upgradeFrom)} unit into…
                {:else}
                    <!-- A phone says it shorter, so the prompt stays whole beside the cash. -->
                    <span>Buy and upgrade<span class="wide">{' '}units</span></span>
                {/if}
                <span class="aside have">· you have <b>${cash}</b></span>
            {:else if mode === Mode.Sell}
                Sell your locomotives <span class="aside have">· you have <b>${cash}</b></span>
            {:else if mode === Mode.Pass}
                Nothing you can sell this round
                <span class="aside">· Balance <b>${gameSession.plannedCash}</b></span>
            {:else if gameSession.isViewingHistory}
                The board as it stood
            {:else if actorId !== undefined}
                {gameSession.getPlayerName(actorId)} {doing}
            {/if}
        </p>
        {#if mode === Mode.Capacity || mode === Mode.Sell}{@render autoSell()}{/if}
        {#if (mode === Mode.Develop && rollsFor === undefined) || mode === Mode.Capacity || mode === Mode.Sell}
            <span class="cash">you have <b>${cash}</b></span>
        {/if}
    </div>

    <div class="rhs">
        {#if mode === Mode.Capacity || mode === Mode.Sell}
            <div class="plan">
                <ul class="chips" aria-label={mode === Mode.Capacity ? 'Invoice' : 'Bill of Sale'}>
                    {#if mode === Mode.Capacity}
                        {#each gameSession.invoice as line (`${line.step.from}>${line.step.locomotiveId}`)}
                            <li
                                class="chip"
                                aria-label="{line.count} × {lineName(line.step)} · ${line.cost}"
                            >
                                {#if line.step.from}
                                    {@render tile(line.step.from)}<span aria-hidden="true">→</span
                                    >{@render tile(line.step.locomotiveId)}
                                    <span class="txt">{line.count} · <b>${line.cost}</b></span>
                                {:else}
                                    {@render tile(line.step.locomotiveId)}
                                    <span class="txt">+{line.count} · <b>${line.cost}</b></span>
                                {/if}
                            </li>
                        {/each}
                    {:else}
                        {#each sales as sale (sale.locomotiveId)}
                            {#if gameSession.held.includes(sale.locomotiveId)}
                                <li
                                    class="chip dash"
                                    aria-label="{locomotiveName(sale.locomotiveId)} · held"
                                >
                                    {@render tile(sale.locomotiveId)}<span class="txt">held</span>
                                </li>
                            {:else}
                                <li
                                    class="chip"
                                    aria-label="{locomotiveName(sale.locomotiveId)} · {sale.plan
                                        .units} sold · +${sale.income}"
                                >
                                    {@render tile(sale.locomotiveId)}
                                    <span class="txt"
                                        >{sale.plan.units} · <b>+${sale.income}</b></span
                                    >
                                </li>
                            {/if}
                        {/each}
                    {/if}
                </ul>
                {#if mode === Mode.Capacity}
                    <span class="balance">Balance <b>${gameSession.plannedCash}</b></span>
                {/if}
            </div>
        {/if}

        <div class="buttons">
            {#if mode === Mode.Develop}
                <button
                    type="button"
                    class="btn ghost"
                    disabled={!gameSession.canAct}
                    onclick={() => gameSession.passDevelopment()}>Develop nothing</button
                >
                {#if chosen !== undefined}
                    {@const cost = gameSession.developLines.find(
                        (line) => line.locomotiveId === chosen
                    )?.cost}
                    <ConfirmButton
                        label="Develop {locomotiveName(chosen)} · ${cost}"
                        onclick={() => gameSession.develop(chosen)}
                    >
                        Develop {@render tile(chosen)} · <b>${cost}</b>
                    </ConfirmButton>
                {:else}
                    <button type="button" class="btn confirm-off" disabled
                        >Develop · choose one</button
                    >
                {/if}
            {:else if mode === Mode.Capacity}
                {@render undoControl(false)}
                {#if spend > 0}
                    <ConfirmButton
                        label="{firstSale ? 'Done, on to selling' : 'Done buying'} · ${spend}"
                        onclick={() => gameSession.finishExpanding()}
                    >
                        {firstSale ? 'Done, on to selling' : 'Done'} · <b>${spend}</b>
                    </ConfirmButton>
                {:else}
                    <ConfirmButton
                        label={firstSale ? 'Nothing to buy, on to selling' : 'Buy nothing'}
                        light
                        onclick={() => gameSession.finishExpanding()}
                    />
                {/if}
            {:else if mode === Mode.Sell}
                {@render undoControl(false)}
                {#if sold.length > 0}
                    <ConfirmButton
                        label="Sell · +${income}"
                        onclick={() => gameSession.ship(gameSession.plannedShipments)}
                    >
                        Sell · <b>+${income}</b>
                    </ConfirmButton>
                {:else}
                    <ConfirmButton
                        label="Hold everything · pass"
                        light
                        onclick={() => gameSession.ship([])}
                    />
                {/if}
            {:else if mode === Mode.Pass}
                {@render undoControl(false)}
                <ConfirmButton label="Done · pass" onclick={() => gameSession.finishExpanding()} />
            {:else}
                {#if standing}<span class="standing">{standing}</span>{/if}
                {@render undoControl(false)}
            {/if}
        </div>
    </div>
</section>

<style>
    /* Desktop: one 62 px band on the desk, the round and prompt on the left, the plan and buttons
       on the right. */
    .bar {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 62px;
        padding: 4px 2px 6px 4px;
        color: var(--lw-on-desk);
        font-family: var(--lw-words);
    }

    /* The left half: the track over the prompt, the automatic selling checkbox beside the prompt
       (beside the track on a phone, where the prompt takes the width). */
    .lhs {
        display: grid;
        grid-template-areas:
            'track track'
            'prompt auto';
        grid-template-columns: auto auto;
        justify-content: start;
        align-items: center;
        gap: 3px 10px;
        min-width: 0;
    }

    .track {
        grid-area: track;
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 2px 6px;
        color: var(--lw-on-desk-quiet);
        font-size: 12px;
        font-weight: 500;
    }

    .track b {
        color: var(--lw-on-desk);
        white-space: nowrap;
    }

    /* The phases as the ledger's thumb-index tabs; the current one a page of the book, lettered
       in red. */
    .track ol {
        display: flex;
        align-items: flex-end;
        gap: 2px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .track li {
        border-radius: 5px 5px 0 0;
        padding: 0 5px;
        background: #ffffff0f;
        box-shadow: inset 0 -2px 0 #ffffff1a;
        font-size: 11.5px;
        font-weight: 600;
        line-height: 20px;
        white-space: nowrap;
    }

    .track li.on {
        background: var(--lw-grain), var(--lw-card);
        box-shadow: inset 0 -2px 0 var(--lw-red);
        color: var(--lw-red-text);
        font-size: 12px;
        font-weight: 700;
    }

    .track .history {
        border-radius: 999px;
        padding: 0 7px;
        background: var(--lw-gold-fill);
        color: var(--lw-ink);
        font-weight: 700;
    }

    .prompt {
        grid-area: prompt;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0 6px;
        margin: 0;
        color: var(--lw-on-desk);
        font-size: 18px;
        font-weight: 700;
        letter-spacing: -0.015em;
        line-height: 1.25;
    }

    .aside {
        color: var(--lw-on-desk-quiet);
        font-size: 14px;
        font-weight: 400;
        letter-spacing: 0;
    }

    .aside b,
    .cash b,
    .balance b {
        color: var(--lw-on-desk);
        font-family: var(--lw-figures);
        font-weight: 700;
    }

    .aside b {
        font-size: 16px;
    }

    .aside.warn {
        color: var(--lw-on-desk);
        font-style: italic;
    }

    .rhs {
        display: flex;
        flex: 1;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
        min-width: 0;
    }

    .plan {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
    }

    .chips {
        display: flex;
        gap: 5px;
        min-width: 0;
        margin: 0;
        padding: 4px 1px;
        overflow-x: auto;
        list-style: none;
        scrollbar-width: thin;
    }

    .chip {
        display: inline-flex;
        flex: none;
        align-items: center;
        gap: 3px;
        height: 28px;
        padding: 0 9px 0 4px;
        font-size: 14px;
        white-space: nowrap;
    }

    /* A planned line is a work-order ticket on the desk: a punched hole, a red perforated edge,
       slightly askew. */
    .chip:not(.dash) {
        border-radius: 2px;
        padding-left: 15px;
        background:
            radial-gradient(
                circle at 6px 50%,
                var(--lw-desk-foot) 0 3px,
                #00000033 3.4px,
                transparent 4px
            ),
            repeating-linear-gradient(180deg, var(--lw-red) 0 2px, transparent 2px 4px) left 11px
                top 0 / 1px 100% no-repeat,
            var(--lw-grain),
            var(--lw-raised);
        box-shadow: 0 2px 3px #00000066;
        color: var(--lw-ink);
    }

    .chip:not(.dash):nth-of-type(odd) {
        transform: rotate(-1.2deg);
    }

    .chip:not(.dash):nth-of-type(even) {
        transform: rotate(0.8deg);
    }

    /* A held sale: an empty slot, dashed on the desk. */
    .chip.dash {
        border: 1.5px dashed #ffffff4d;
        border-radius: 999px;
        color: var(--lw-on-desk-quiet);
    }

    .txt,
    .txt b {
        font-family: var(--lw-figures);
        font-size: 14px;
        font-weight: 700;
    }

    .auto {
        grid-area: auto;
        display: inline-flex;
        flex: none;
        align-items: center;
        gap: 4px;
        color: var(--lw-on-desk-quiet);
        font-size: 12px;
    }

    .auto input {
        width: 14px;
        height: 14px;
        accent-color: var(--lw-gold);
    }

    .balance {
        flex: none;
        color: var(--lw-on-desk-quiet);
        font-size: 14px;
        white-space: nowrap;
    }

    .balance b {
        font-size: 17px;
    }

    .buttons {
        display: flex;
        flex: none;
        align-items: center;
        gap: 8px;
    }

    .standing {
        color: var(--lw-on-desk-quiet);
        font-size: 15px;
    }

    .btn {
        display: inline-flex;
        align-items: center;
        height: 36px;
        border-radius: 5px;
        padding: 0 13px;
        font-family: var(--lw-words);
        font-size: 15px;
        font-weight: 700;
        white-space: nowrap;
    }

    .btn.ghost {
        background: transparent;
        box-shadow: inset 0 0 0 1.5px var(--lw-desk-line);
        color: var(--lw-on-desk);
    }

    .btn.ghost:disabled {
        color: var(--lw-on-desk-quiet);
    }

    .btn.confirm-off {
        background: #ffffff0f;
        box-shadow: inset 0 0 0 1.5px #ffffff26;
        color: var(--lw-on-desk-quiet);
    }

    .undo {
        display: inline-flex;
        align-items: baseline;
        gap: 4px;
        white-space: nowrap;
    }

    .why {
        color: var(--lw-on-desk-quiet);
        font-size: 12px;
        font-style: italic;
    }

    .link {
        color: var(--lw-on-desk-quiet);
        font-family: var(--lw-words);
        font-size: 12px;
    }

    .link.live {
        color: var(--lw-on-desk);
        text-decoration: underline;
        text-underline-offset: 3px;
    }

    /* Tablet: the plan and the buttons take a line of their own under the prompt. */
    @container lw-table (width < 860px) {
        .bar {
            flex-wrap: wrap;
            gap: 6px 10px;
            padding: 4px 2px 8px 4px;
        }

        .lhs {
            flex: 1 1 100%;
        }

        .prompt {
            font-size: 17px;
        }

        .aside {
            font-size: 14px;
        }

        .rhs {
            flex: 1 1 100%;
            justify-content: space-between;
        }

        .btn {
            height: 40px;
        }
    }

    .cash {
        display: none;
    }

    /* Phone: on top of the desk, above the board. Line 1: the step's tab and the prompt, the
       viewer's cash at the right (the round is on the turn strip); line 2: the plan's tickets,
       then automatic selling; line 3: Undo or the pass, and the full-width 44 px confirm. */
    @container lw-table (width < 520px) {
        .bar {
            display: grid;
            grid-template-areas:
                'track prompt cash'
                'plan plan auto'
                'buttons buttons buttons';
            grid-template-columns: auto minmax(0, 1fr) auto;
            align-items: center;
            gap: 6px 8px;
            padding: 0 12px 10px;
        }

        .lhs,
        .rhs,
        .track {
            display: contents;
        }

        .track ol {
            grid-area: track;
        }

        .track li.on {
            border-radius: 4px 4px 0 0;
            padding: 1px 9px 2px;
            font-size: 10.5px;
            letter-spacing: 0.08em;
            line-height: 17px;
            text-transform: uppercase;
        }

        /* Undo in the track (Development) and the History tag take the line under the prompt,
           which holds the plan only in Capacity and selling, so the prompt keeps its line. */
        .track > :global(.undo),
        .track > .history {
            grid-area: plan;
            justify-self: start;
        }

        .track > .history {
            justify-self: end;
        }

        .track b,
        .track ol li:not(.on),
        .have,
        .wide,
        .balance {
            display: none;
        }

        .prompt {
            display: block;
            overflow: hidden;
            font-size: 17px;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .prompt :global(.tile) {
            vertical-align: -4px;
        }

        .aside {
            font-size: 13px;
        }

        .prompt:has(.warn) {
            white-space: normal;
        }

        .aside.warn {
            display: block;
            font-size: 12.5px;
        }

        .cash {
            grid-area: cash;
            display: inline;
            color: var(--lw-on-desk-quiet);
            font-size: 14px;
            white-space: nowrap;
        }

        .cash b {
            font-size: 17px;
        }

        .plan {
            grid-area: plan;
            overflow-x: auto;
        }

        .auto {
            grid-area: auto;
        }

        .buttons {
            grid-area: buttons;
            gap: 8px;
        }

        .buttons > :global(:first-child:not(:last-child)) {
            flex: 0 0 34%;
        }

        .buttons > :global(:last-child) {
            flex: 1;
        }

        .btn,
        .buttons :global(.confirm) {
            height: 44px;
            justify-content: center;
        }

        .standing {
            font-size: 14px;
        }
    }
</style>
