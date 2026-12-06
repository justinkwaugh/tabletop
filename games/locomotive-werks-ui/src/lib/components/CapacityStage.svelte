<script lang="ts">
    import type { LocomotiveId } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { CapacityOption } from '$lib/model/session.svelte.js'
    import type { CapacityStep } from '$lib/model/selection.js'
    import { kindColor, locomotiveName } from '$lib/utils/locomotives.js'
    import ConfirmButton from './ConfirmButton.svelte'
    import LocomotiveBadge from './LocomotiveBadge.svelte'
    import StageBand from './StageBand.svelte'
    import StatusLine from './StatusLine.svelte'

    // Production Capacity: BUY | UPGRADE | INVOICE. A solid button per werk buys one unit at its
    // unit cost; a plain button per older werk into a newer one upgrades one unit for the
    // difference. Each press adds a line to the Invoice and Undo takes the last off; nothing is
    // bought until the one confirm. Costs, what may follow and the Balance come from the engine.
    // Under Buy and Ship the same turn goes on to selling.
    const gameSession = getGameSession()
    const uid = $props.id()

    const firstSale = $derived(
        gameSession.buyAndShip && gameSession.gameState.sellingRound?.number === 1
    )
    const spend = $derived(gameSession.plannedSpend)

    // A line that wraps breaks between names, never inside one ("Fast I").
    function whole(locomotiveId: LocomotiveId): string {
        return locomotiveName(locomotiveId).replaceAll(' ', '\u00a0')
    }

    function lineText(step: CapacityStep): string {
        return step.from
            ? `Upgrade ${whole(step.from)} → ${whole(step.locomotiveId)}`
            : `Buy ${whole(step.locomotiveId)}`
    }

    function upgradeName(option: CapacityOption): string {
        return `Upgrade 1 ${locomotiveName(option.step.from ?? option.step.locomotiveId)} to ${locomotiveName(option.step.locomotiveId)} · $${option.cost}`
    }
</script>

<section class="capacity-stage" aria-label="Production Capacity">
    <StatusLine />
    <StageBand title="Buy and upgrade units" funds="You have" cash={gameSession.myCash} />
    <div class="columns">
        <div class="column" role="group" aria-labelledby="{uid}-buy">
            <h3 class="head" id="{uid}-buy">Buy</h3>
            <div class="buttons buys">
                {#each gameSession.buyOptions as option (option.step.locomotiveId)}
                    {@const name = locomotiveName(option.step.locomotiveId)}
                    <button
                        type="button"
                        class="move buy"
                        class:off={!option.possible}
                        style:--kind={kindColor(option.step.locomotiveId, gameSession.kindPalette)}
                        disabled={gameSession.busy || !option.possible}
                        onclick={() => gameSession.planStep(option.step)}
                        aria-label="Buy 1 {name} · ${option.cost}"
                    >
                        <span class="what">
                            <span class="verb">Buy 1</span>
                            <span class="name">{name}</span>
                        </span>
                        <span class="tag px">${option.cost}</span>
                    </button>
                {/each}
            </div>
        </div>
        <div class="column" role="group" aria-labelledby="{uid}-upgrade">
            <h3 class="head" id="{uid}-upgrade">Upgrade</h3>
            <div class="buttons">
                {#each gameSession.upgradeOptions as option (`${option.step.from}>${option.step.locomotiveId}`)}
                    <button
                        type="button"
                        class="move up"
                        class:off={!option.possible}
                        disabled={gameSession.busy || !option.possible}
                        onclick={() => gameSession.planStep(option.step)}
                        aria-label={upgradeName(option)}
                    >
                        <span class="what row">
                            {#if option.step.from}<LocomotiveBadge
                                    locomotiveId={option.step.from}
                                    full
                                />{/if}
                            <span class="arrow" aria-hidden="true">→</span>
                            <LocomotiveBadge locomotiveId={option.step.locomotiveId} full />
                        </span>
                        <span class="tag px">${option.cost}</span>
                    </button>
                {:else}
                    <span class="empty">Nothing to upgrade</span>
                {/each}
            </div>
        </div>
        <div class="column bill" role="group" aria-labelledby="{uid}-invoice">
            <h3 class="head" id="{uid}-invoice">Invoice</h3>
            <ul class="lines">
                {#each gameSession.invoice as line (`${line.step.from}>${line.step.locomotiveId}`)}
                    <li class="line">
                        <span class="count">{line.count} ×</span>
                        <span class="text">{lineText(line.step)}</span>
                        <span class="leader"></span>
                        <span class="amount px">${line.cost}</span>
                    </li>
                {:else}
                    <li class="line empty">Nothing on the invoice yet</li>
                {/each}
            </ul>
            <div class="total">
                <span>Total</span><span class="px">${spend}</span>
                <span class="balance-inline"
                    >Balance <span class="px">${gameSession.plannedCash}</span></span
                >
            </div>
            <div class="balance">
                <span>Balance</span><span class="px">${gameSession.plannedCash}</span>
            </div>
            <div class="go">
                {#if spend > 0}
                    <ConfirmButton
                        label={firstSale ? 'Done, on to selling ·' : 'Done buying ·'}
                        amount="${spend}"
                        onclick={() => gameSession.finishExpanding()}
                    />
                {:else}
                    <ConfirmButton
                        label={firstSale ? 'Nothing to buy, on to selling' : 'Buy nothing'}
                        light
                        onclick={() => gameSession.finishExpanding()}
                    />
                {/if}
            </div>
        </div>
        <div class="check">
            <label class="auto-ship">
                <input
                    type="checkbox"
                    checked={gameSession.autoShip}
                    disabled={gameSession.busy}
                    onchange={(event) => gameSession.setAutoShip(event.currentTarget.checked)}
                />
                Sell everything automatically this round
            </label>
        </div>
    </div>
</section>

<style>
    .capacity-stage {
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

    .columns {
        display: grid;
        flex: 1;
        /* As drawn at 1440 (BUY 290 px, UPGRADE 360 px, the INVOICE the other 426 px), in
           proportion on narrower desktops. BUY and UPGRADE keep their automatic minimum width, so
           they are never narrower than their buttons on one row; the INVOICE takes what is left. */
        grid-template-columns: 290fr 360fr 426fr;
        grid-template-rows: minmax(0, 1fr) auto;
        min-height: 0;
    }

    .column {
        display: flex;
        flex-direction: column;
        gap: 8px;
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

    .move {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        min-height: 58px;
        border: 2px solid rgba(22, 20, 15, 0.45);
        border-radius: 12px;
        padding: 6px 8px 6px 14px;
        box-shadow: 0 2px 0 rgba(16, 28, 40, 0.28);
        color: #16140f;
        font-family: inherit;
        text-align: left;
    }

    .buy {
        background: var(--kind);
    }

    .up {
        border-color: #25303a;
        background: #f7f9fb;
        color: #232d36;
    }

    @media (hover: hover) {
        .buy:hover:not(:disabled) {
            box-shadow:
                inset 0 0 0 100px rgba(255, 255, 255, 0.12),
                0 2px 0 rgba(16, 28, 40, 0.28);
        }

        .up:hover:not(:disabled) {
            background: #e2e8ec;
        }
    }

    .what {
        display: flex;
        flex-direction: column;
        min-width: 0;
        line-height: 1.2;
    }

    .what.row {
        flex-direction: row;
        align-items: center;
        gap: 4px 6px;
    }

    .verb {
        font-size: 13px;
        font-weight: 700;
        letter-spacing: 0.04em;
    }

    .name {
        font-size: 17px;
        font-weight: 700;
        white-space: nowrap;
    }

    .tag {
        display: inline-flex;
        flex: none;
        align-items: center;
        justify-content: center;
        min-width: 56px;
        height: 42px;
        border: 2px solid #232d36;
        border-radius: 999px;
        padding: 0 10px;
        background: #f7f9fb;
        font-size: 22px;
    }

    .up .tag {
        border-color: #25303a;
        background: #25303a;
        color: #f7f9fb;
    }

    /* A press the plan cannot cover stays in place, greyed, its price readable, also under the
       veil while a press saves. */
    .move.off {
        border-color: #a9b8c4;
        background: #cfd8de;
        box-shadow: none;
        color: #5d6f7f;
    }

    .move.off .tag {
        border-color: #8fa0ad;
        background: #e2e8ec;
        color: #46596b;
    }

    .move.off :global(.badge) {
        opacity: 0.6;
    }

    .empty {
        display: flex;
        align-items: center;
        min-height: 58px;
        color: #6f8291;
        font-size: 14px;
        font-style: italic;
    }

    .bill {
        grid-column: 3;
        grid-row: 1 / 3;
        gap: 2px;
        min-width: 0;
        padding: 10px 14px;
        background: #f7f9fb;
    }

    .bill .head {
        margin-bottom: 1px;
        border-bottom: 1px solid #b7c5cf;
        padding-bottom: 3px;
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
        align-items: baseline;
        gap: 8px;
        min-height: 27px;
        padding-top: 2px;
        font-size: 15px;
    }

    .line.empty {
        color: #6f8291;
        font-style: italic;
    }

    .count {
        flex: none;
        min-width: 26px;
        font-weight: 700;
    }

    .text {
        min-width: 0;
        line-height: 1.2;
    }

    .leader {
        flex: 1;
        min-width: 6px;
        border-bottom: 1.5px dotted #9aabb8;
    }

    .amount {
        flex: none;
        font-size: 19px;
        line-height: 1;
    }

    .total {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        margin-top: 2px;
        border-top: 3px double #232d36;
        padding-top: 4px;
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
        margin-top: 6px;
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

    /* A narrow panel (phones and tablets): BUY (two across), UPGRADE (full width), then the
       Invoice with Total and Balance on one line and its confirm kept in view, and the checkbox
       row last. */
    @container lw-action (width < 56rem) {
        .capacity-stage {
            height: auto;
            overflow: visible;
        }

        .columns {
            display: block;
        }

        .column {
            gap: 5px;
            padding: 6px 10px 4px;
        }

        .column + .column {
            border-top: 1px solid #c8d3dc;
            border-left: 0;
        }

        .buttons {
            gap: 8px;
            overflow: visible;
        }

        .buys {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
        }

        .move {
            gap: 4px;
            min-height: 50px;
            padding: 3px 4px 3px 8px;
        }

        /* Two long badges too wide for the screen take two rows. */
        .what.row {
            flex-wrap: wrap;
        }

        .verb {
            font-size: 12px;
        }

        /* A name too long for a button two across wraps rather than slipping under the tag. */
        .name {
            font-size: 14px;
            white-space: normal;
        }

        .tag {
            min-width: 40px;
            height: 38px;
            padding: 0 6px;
            font-size: 18px;
        }

        .bill {
            padding: 6px 12px;
        }

        .lines {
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
