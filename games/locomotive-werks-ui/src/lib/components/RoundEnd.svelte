<script lang="ts">
    import { OrderTie, type MarketStep } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { RoundEnd } from '$lib/model/session.svelte.js'
    import { kindColor, locomotiveName } from '$lib/utils/locomotives.js'
    import BlankDie from './BlankDie.svelte'
    import PlayerChip from './PlayerChip.svelte'
    import SaleDie from './SaleDie.svelte'
    import StatusLine from './StatusLine.svelte'

    // The end of a round in one box: TAXES | PLAYER ORDER | MARKET DEMANDS, all at once, from the
    // round's Taxes and Market Demands records, then one button on to the next round. The button is
    // the viewer's own acknowledgement, not a game action: nobody waits on it.
    let { end }: { end: RoundEnd } = $props()

    const gameSession = getGameSession()
    const uid = $props.id()

    const TIES: Record<OrderTie, string> = {
        [OrderTie.None]: '',
        [OrderTie.First]: 'first',
        [OrderTie.Middle]: 'middle',
        [OrderTie.Last]: 'last'
    }

    const next = $derived(end.round + 1)
    const order = $derived(end.taxes.order.map((place) => place.playerId))
    const was = $derived(
        end.taxes.previousOrder.map((playerId) => gameSession.getPlayerName(playerId)).join(', ')
    )

    function moveLabel(moved: number): string {
        return moved > 0 ? `up ${moved}` : moved < 0 ? `down ${-moved}` : 'stayed'
    }

    function changed(step: MarketStep): boolean {
        return step.returned > 0 || step.added > 0 || step.rolls.length > 0
    }

    function dice(count: number): number[] {
        return Array.from({ length: count }, (_, index) => index)
    }
</script>

{#snippet who(playerId: string)}
    <span class="who">
        <PlayerChip {playerId} size={24} />
        <span class="name">{gameSession.getPlayerName(playerId)}</span>
        {#if playerId === gameSession.myPlayerId}<span class="you">you</span>{/if}
    </span>
{/snippet}

<section class="round-end" aria-labelledby="{uid}-title">
    <StatusLine ended={{ round: end.round, order }} />
    <div class="band">
        <h2 class="title" id="{uid}-title">Round {end.round} ended</h2>
        <span class="funds">You have <b class="px">${gameSession.myCash}</b></span>
    </div>
    <div class="panels">
        <div class="panel" role="group" aria-labelledby="{uid}-taxes">
            <div class="head tax-row">
                <h3 id="{uid}-taxes">Taxes</h3>
                <span class="n">Cash</span>
                <span class="n">Tax</span>
                <span class="n">After</span>
            </div>
            <ul class="rows">
                {#each end.taxes.lines as line (line.playerId)}
                    <li class="tax-row">
                        {@render who(line.playerId)}
                        <span class="n px">${line.cash}</span>
                        <span class="n tax">−<span class="px">${line.tax}</span></span>
                        <span class="n after px">${line.after}</span>
                    </li>
                {/each}
            </ul>
            <div class="foot">
                <span>To the Bank</span><span class="px">${end.taxes.toBank}</span>
            </div>
        </div>
        <div class="panel" role="group" aria-labelledby="{uid}-order">
            <div class="head">
                <h3 id="{uid}-order">Player Order</h3>
                <span class="sub">least cash first</span>
            </div>
            <ol class="rows">
                {#each end.taxes.order as place, index (place.playerId)}
                    <li class="order-row">
                        <span class="place">{index + 1}</span>
                        {@render who(place.playerId)}
                        <span
                            class="move"
                            class:up={place.moved > 0}
                            class:down={place.moved < 0}
                            role="img"
                            aria-label={moveLabel(place.moved)}
                            >{place.moved > 0
                                ? `▲ ${place.moved}`
                                : place.moved < 0
                                  ? `▼ ${-place.moved}`
                                  : '–'}</span
                        >
                        <span class="n px">${place.cash}</span>
                        <span class="tie {TIES[place.tie]}"
                            >{#if place.tie === OrderTie.First}<span class="tie-label"
                                    >tie · order kept</span
                                >{/if}</span
                        >
                    </li>
                {/each}
            </ol>
            <div class="foot thin">
                <span>Round {next}</span><span class="was">was {was}</span>
            </div>
        </div>
        <div class="panel" role="group" aria-labelledby="{uid}-market">
            <div class="head"><h3 id="{uid}-market">Market Demands</h3></div>
            <ul class="bands">
                {#each end.market as step (step.locomotiveId)}
                    {#if changed(step)}
                        <li
                            class="market"
                            style:--kind={kindColor(step.locomotiveId, gameSession.kindPalette)}
                        >
                            <span class="loco">{locomotiveName(step.locomotiveId)}</span>
                            <span class="leader"></span>
                            <span class="marks">
                                {#if step.returned > 0}
                                    <span
                                        class="pm"
                                        role="img"
                                        aria-label="{step.returned} {step.returned === 1
                                            ? 'die'
                                            : 'dice'} to the pool"
                                        >−{#each dice(step.returned) as die (die)}<BlankDie
                                                size={21}
                                            />{/each}</span
                                    >
                                {/if}
                                {#if step.added > 0}
                                    {#if step.returned > 0}<span class="sep">·</span>{/if}
                                    <span
                                        class="pm"
                                        role="img"
                                        aria-label="{step.added} {step.added === 1
                                            ? 'die'
                                            : 'dice'} added"
                                        >+{#each dice(step.added) as die (die)}<BlankDie
                                                size={21}
                                            />{/each}</span
                                    >
                                {/if}
                                {#if step.rolls.length > 0}
                                    {#if step.returned > 0 || step.added > 0}<span class="sep"
                                            >·</span
                                        >{/if}
                                    <span>rolled</span>
                                    <span class="rolled">
                                        {#each step.rolls as face, index (index)}
                                            <SaleDie {face} size={21} />
                                        {/each}
                                    </span>
                                {/if}
                            </span>
                        </li>
                    {:else}
                        <li class="market plain">
                            <span class="loco">{locomotiveName(step.locomotiveId)}</span>
                            <span class="leader"></span>
                            <span class="marks">no change</span>
                        </li>
                    {/if}
                {/each}
            </ul>
        </div>
    </div>
    <div class="go">
        <button
            type="button"
            class="primary next"
            disabled={gameSession.busy}
            onclick={() => gameSession.acknowledgeRoundEnd()}>On to round {next}</button
        >
    </div>
</section>

<style>
    .round-end {
        display: flex;
        flex-direction: column;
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
        margin: 0;
        font-size: 17px;
        font-weight: 700;
    }

    .funds {
        color: #b9c7d3;
        font-size: 14px;
    }

    .funds .px {
        color: #e9eef2;
        font-size: 18px;
    }

    .panels {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        align-items: stretch;
    }

    .panel {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
        padding: 9px 14px 10px;
        background: #f7f9fb;
    }

    .panel + .panel {
        border-left: 1px solid #c8d3dc;
    }

    .head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 2px;
        border-bottom: 1px solid #b7c5cf;
        padding-bottom: 4px;
        color: #46596b;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.1em;
        text-transform: uppercase;
    }

    .head h3 {
        margin: 0;
        font: inherit;
    }

    .head .n {
        letter-spacing: 0.06em;
    }

    .sub {
        color: #46596b;
        font-size: 13px;
        font-style: italic;
        font-weight: 400;
        letter-spacing: 0;
        text-transform: none;
    }

    .rows,
    .bands {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .who {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        min-width: 0;
        white-space: nowrap;
    }

    .name {
        overflow: hidden;
        font-size: 15px;
        font-weight: 700;
        text-overflow: ellipsis;
    }

    .you {
        flex: none;
        border-radius: 999px;
        padding: 1px 7px 2px;
        background: #25303a;
        color: #e9eef2;
        font-size: 12px;
        font-weight: 700;
        line-height: 1.2;
    }

    .n {
        text-align: right;
    }

    .tax-row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 46px 46px 50px;
        align-items: center;
        column-gap: 6px;
        min-height: 30px;
    }

    .head.tax-row {
        min-height: 0;
        align-items: baseline;
    }

    .tax-row .px,
    .order-row .px {
        font-size: 18px;
    }

    .tax {
        color: #7a3a1a;
    }

    .tax-row .after {
        font-size: 20px;
    }

    .foot {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        margin-top: auto;
        border-top: 3px double #232d36;
        padding-top: 5px;
        font-size: 14px;
        font-weight: 700;
    }

    .foot .px {
        font-size: 20px;
    }

    .foot.thin {
        color: #46596b;
        font-size: 13px;
        font-weight: 400;
    }

    .foot.thin span:first-child {
        flex: none;
        color: #232d36;
        font-weight: 700;
    }

    .was {
        overflow: hidden;
        margin-left: 8px;
        font-style: italic;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .order-row {
        position: relative;
        display: grid;
        grid-template-columns: 18px minmax(0, 1fr) 32px 38px 112px;
        align-items: center;
        min-height: 30px;
    }

    .place {
        font-family: 'LW Abril', Georgia, serif;
        font-size: 18px;
    }

    .move {
        color: #7d8d99;
        font:
            700 13px 'Helvetica Neue',
            Arial,
            sans-serif;
        text-align: center;
        white-space: nowrap;
    }

    .move.up {
        color: #1f6b33;
    }

    .move.down {
        color: #9c2632;
    }

    /* A run of tied players is joined by a bracket from the first one's middle to the last one's,
       labelled beside it. */
    .tie {
        position: relative;
        align-self: stretch;
    }

    .tie.first::before,
    .tie.middle::before,
    .tie.last::before {
        position: absolute;
        left: 8px;
        width: 10px;
        border: 2px solid #232d36;
        border-left: 0;
        content: '';
    }

    .tie.first::before {
        top: 50%;
        bottom: 0;
        border-bottom: 0;
        border-radius: 0 6px 0 0;
    }

    .tie.middle::before {
        top: 0;
        bottom: 0;
        border-top: 0;
        border-bottom: 0;
    }

    .tie.last::before {
        top: 0;
        bottom: 50%;
        border-top: 0;
        border-radius: 0 0 6px 0;
    }

    .tie-label {
        position: absolute;
        top: calc(50% + 7px);
        left: 23px;
        font-size: 12.5px;
        font-style: italic;
        line-height: 1.05;
        white-space: nowrap;
    }

    .market {
        display: flex;
        align-items: center;
        gap: 6px;
        min-height: 31px;
        margin: 1px 0;
        border-radius: 6px;
        padding: 0 8px;
        background: var(--kind);
        box-shadow: inset 0 0 0 1.5px rgba(22, 20, 15, 0.4);
        color: #16140f;
    }

    .market.plain {
        background: none;
        box-shadow: none;
        color: #46596b;
    }

    .loco {
        font-size: 14.5px;
        font-weight: 700;
        white-space: nowrap;
    }

    .plain .loco {
        font-weight: 400;
    }

    .leader {
        flex: 1;
        min-width: 6px;
        border-bottom: 1.5px dotted rgba(22, 20, 15, 0.35);
    }

    .plain .leader {
        border-bottom-color: #9aabb8;
    }

    .marks {
        display: inline-flex;
        flex: none;
        align-items: center;
        gap: 4px;
        font-size: 13px;
        white-space: nowrap;
    }

    .plain .marks {
        font-style: italic;
    }

    .pm {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        font-size: 17px;
        font-weight: 700;
        line-height: 1;
    }

    .rolled {
        display: inline-flex;
        align-items: center;
        gap: 1px;
    }

    .go {
        display: flex;
        align-items: center;
        gap: 14px;
        border-top: 1px solid #c8d3dc;
        padding: 8px 14px 10px;
        background: #e9eef2;
    }

    .next {
        min-height: 44px;
        border: 2px solid #25303a;
        border-radius: 999px;
        padding: 0 22px;
        font-size: 16px;
        font-weight: 700;
        white-space: nowrap;
    }

    /* Phones: the panels stack in the same order and the button stays on screen at the foot of the
       box. The two foot lines are dropped to fit. */
    @media (max-width: 639px) {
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

        .panels {
            display: block;
        }

        .panel {
            gap: 0;
            padding: 5px 10px 6px;
        }

        .panel + .panel {
            border-top: 1px solid #c8d3dc;
            border-left: 0;
        }

        .foot {
            display: none;
        }

        .tax-row,
        .order-row {
            min-height: 27px;
        }

        .name {
            font-size: 14.5px;
        }

        .market {
            min-height: 28px;
        }

        .go {
            position: sticky;
            bottom: 0;
            z-index: 1;
            padding: 7px 10px 8px;
        }

        .next {
            flex: 1;
            min-height: 48px;
        }
    }
</style>
