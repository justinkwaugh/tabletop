<script lang="ts">
    import {
        OrderTie,
        TaxGoal,
        WINNING_CASH,
        taxGoal,
        type MarketStep,
        type TaxLine
    } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { GameOver, RoundEnd } from '$lib/model/session.svelte.js'
    import { kindColor, locomotiveName } from '$lib/utils/locomotives.js'
    import BlankDie from './BlankDie.svelte'
    import CashByRound from './CashByRound.svelte'
    import PlayerChip from './PlayerChip.svelte'
    import SaleDie from './SaleDie.svelte'
    import StatusLine from './StatusLine.svelte'

    // The end of a round in one box: TAXES | PLAYER ORDER | MARKET DEMANDS, all at once, from the
    // round's Taxes and Market Demands records, then one button on to the next round. The button is
    // the viewer's own acknowledgement, not a game action: nobody waits on it. At the end of the
    // game the same box shows TAXES | FINAL STANDINGS | CASH BY ROUND, with no button.
    let { end }: { end: RoundEnd | GameOver } = $props()

    const gameSession = getGameSession()
    const uid = $props.id()

    const TIES: Record<OrderTie, string> = {
        [OrderTie.None]: '',
        [OrderTie.First]: 'first',
        [OrderTie.Middle]: 'middle',
        [OrderTie.Last]: 'last'
    }

    const ended = $derived('market' in end ? end : undefined)
    const over = $derived('standings' in end ? end : undefined)

    const next = $derived(end.round + 1)
    // At the end of the game the strip keeps the last round's order: no next round is seated.
    const order = $derived(
        ended ? ended.taxes.order.map((place) => place.playerId) : end.taxes.previousOrder
    )
    const was = $derived(
        end.taxes.previousOrder.map((playerId) => gameSession.getPlayerName(playerId)).join(', ')
    )
    const winners = $derived(
        (over?.standings ?? [])
            .filter((standing) => standing.winner)
            .map((standing) => gameSession.getPlayerName(standing.playerId))
    )

    function goalTag(line: TaxLine): { label: string; reached: boolean } | undefined {
        switch (taxGoal(line)) {
            case TaxGoal.Reached:
                return {
                    label: `$${line.cash} → $${line.after} · $${WINNING_CASH}+`,
                    reached: true
                }
            case TaxGoal.Missed:
                return {
                    label: `$${line.cash} → $${line.after} · under $${WINNING_CASH}`,
                    reached: false
                }
            case TaxGoal.None:
                return undefined
        }
    }

    // The laurel: leaves set round a circle of radius 6.6 about (10, 11) in a 20-unit square, four
    // a side, each tilted 28° off the circle, on a stem along the circle's foot.
    const LAUREL_RADIUS = 6.6
    const DEGREE = Math.PI / 180

    function onLaurel(angle: number): [number, number] {
        return [
            10 + LAUREL_RADIUS * Math.cos(angle * DEGREE),
            11 + LAUREL_RADIUS * Math.sin(angle * DEGREE)
        ]
    }

    function leaf(angle: number, side: number): string {
        const [x, y] = onLaurel(angle)
        const along = Math.atan2(side * Math.sin(angle * DEGREE), side * Math.cos(angle * DEGREE))
        const turn = along / DEGREE + side * 28
        return `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${turn.toFixed(0)})`
    }

    const LAUREL_LEAVES = [
        ...[128, 162, 196, 230].map((angle) => leaf(angle, -1)),
        ...[52, 18, -16, -50].map((angle) => leaf(angle, 1))
    ]
    const [stemFromX, stemFromY] = onLaurel(236)
    const [stemToX, stemToY] = onLaurel(-56)
    const LAUREL_STEM = `M${stemFromX.toFixed(2)} ${stemFromY.toFixed(2)} A${LAUREL_RADIUS} ${LAUREL_RADIUS} 0 0 0 10 ${11 + LAUREL_RADIUS} A${LAUREL_RADIUS} ${LAUREL_RADIUS} 0 0 0 ${stemToX.toFixed(2)} ${stemToY.toFixed(2)}`

    function joinNames(names: string[]): string {
        return names.length > 1
            ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
            : names.join('')
    }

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

<!-- A small laurel in ink: two sprays of leaves on a stem. -->
{#snippet laurel()}
    <svg class="laurel" viewBox="0 0 20 20" aria-hidden="true">
        <path class="stem" d={LAUREL_STEM}></path>
        {#each LAUREL_LEAVES as leaf (leaf)}
            <path class="leaf" d="M0 0 Q2.3 -2.9 0 -6 Q-2.3 -2.9 0 0Z" transform={leaf}></path>
        {/each}
    </svg>
{/snippet}

<section class="round-end" aria-labelledby="{uid}-title">
    <StatusLine ended={{ round: end.round, order, over: !!over }} />
    <div class="band">
        {#if over}
            <h2 class="title" id="{uid}-title">
                Game over · Round {end.round}<span class="funds"
                    >&nbsp;· {winners.length > 1 ? 'tied winners' : 'winner'}:
                    <b class="winners">{joinNames(winners)}</b></span
                >
            </h2>
        {:else}
            <h2 class="title" id="{uid}-title">Round {end.round} ended</h2>
            <span class="funds">You have <b class="px">${gameSession.myCash}</b></span>
        {/if}
    </div>
    <div class="panels" class:two={over && !over.cashByRound}>
        <div class="panel" role="group" aria-labelledby="{uid}-taxes">
            <div class="head tax-row">
                <h3 id="{uid}-taxes">Taxes</h3>
                <span class="n">Cash</span>
                <span class="n">Tax</span>
                <span class="n">After</span>
            </div>
            <ul class="rows">
                {#each end.taxes.lines as line (line.playerId)}
                    {@const tag = goalTag(line)}
                    <li class="tax-row">
                        {@render who(line.playerId)}
                        <span class="n px">${line.cash}</span>
                        <span class="n tax">−<span class="px">${line.tax}</span></span>
                        <span class="n after px">${line.after}</span>
                        {#if tag}
                            <span class="goal" class:reached={tag.reached}>{tag.label}</span>
                        {/if}
                    </li>
                {/each}
            </ul>
            <div class="foot">
                <span>To the Bank</span><span class="px">${end.taxes.toBank}</span>
            </div>
        </div>
        {#if ended}
            <div class="panel" role="group" aria-labelledby="{uid}-order">
                <div class="head">
                    <h3 id="{uid}-order">Player Order</h3>
                    <span class="sub">least cash first</span>
                </div>
                <ol class="rows">
                    {#each ended.taxes.order as place, index (place.playerId)}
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
                    {#each ended.market as step (step.locomotiveId)}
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
        {:else if over}
            <div class="panel" role="group" aria-labelledby="{uid}-standings">
                <div class="head">
                    <h3 id="{uid}-standings">Final Standings</h3>
                    <span class="sub">most cash</span>
                </div>
                <ol
                    class="rows"
                    class:tied={over.standings.some((standing) => standing.tie !== OrderTie.None)}
                >
                    {#each over.standings as standing (standing.playerId)}
                        <li class="standing-row" class:won={standing.winner}>
                            <span class="place">{standing.place}</span>
                            {@render who(standing.playerId)}
                            {#if standing.winner}
                                <span class="mark"
                                    ><span class="winner">{@render laurel()}winner</span></span
                                >
                            {/if}
                            <span class="n px">${standing.cash}</span>
                            <span class="tie {TIES[standing.tie]}"
                                >{#if standing.tie === OrderTie.First}<span class="tie-label"
                                        >tie</span
                                    >{/if}</span
                            >
                        </li>
                    {/each}
                </ol>
            </div>
            {#if over.cashByRound}
                <div class="panel" role="group" aria-labelledby="{uid}-cash">
                    <div class="head">
                        <h3 id="{uid}-cash">Cash by Round</h3>
                        <span class="sub">after taxes</span>
                    </div>
                    <CashByRound lines={over.cashByRound} />
                </div>
            {/if}
        {/if}
    </div>
    {#if ended}
        <div class="go">
            <button
                type="button"
                class="primary next"
                disabled={gameSession.busy}
                onclick={() => gameSession.acknowledgeRoundEnd()}>On to round {next}</button
            >
        </div>
    {/if}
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

    /* At the game end the winner follows the round in the heading. */
    .title .funds {
        font-weight: 400;
    }

    .funds .px {
        color: #e9eef2;
        font-size: 18px;
    }

    .winners {
        color: #e9eef2;
        font-size: 16px;
    }

    .panels {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        align-items: stretch;
    }

    .panels.two {
        grid-template-columns: repeat(2, minmax(0, 1fr));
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

    /* A tag under a line that ends the game ($300+) or came close and fell under: a label. */
    .goal {
        grid-column: 2 / -1;
        justify-self: end;
        margin: 0 0 3px;
        border: 1.5px solid #7a3a1a;
        border-radius: 999px;
        padding: 0 8px 1px;
        color: #7a3a1a;
        font-size: 12px;
        font-weight: 700;
        line-height: 1.3;
        white-space: nowrap;
    }

    .goal.reached {
        border-color: #25303a;
        background: #25303a;
        color: #e9eef2;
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

    /* The last column holds a tie's bracket; with no tie it gives its room to the names. */
    .standing-row {
        position: relative;
        display: grid;
        grid-template-columns: 18px minmax(0, 1fr) 92px 50px 8px;
        align-items: center;
        min-height: 32px;
    }

    .tied .standing-row {
        grid-template-columns: 18px minmax(0, 1fr) 92px 50px 40px;
    }

    /* A row with no winner tag gives the tag's column to the name. */
    .standing-row:not(.won) .who {
        grid-column: 2 / 4;
    }

    .standing-row .px {
        font-size: 19px;
    }

    .standing-row.won .px {
        font-size: 22px;
    }

    .mark {
        display: flex;
        justify-content: flex-end;
        padding-right: 4px;
    }

    /* The winner tag: an ink outline with a laurel, not gold (gold means selectable) and not
       filled (filled is the "you" tag). */
    .winner {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        border: 1.5px solid #232d36;
        border-radius: 999px;
        padding: 1px 9px 2px 5px;
        font-size: 12.5px;
        font-weight: 700;
        line-height: 1.2;
        white-space: nowrap;
    }

    .laurel {
        display: block;
        width: 20px;
        height: 20px;
        flex: none;
    }

    .laurel .stem {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.1;
    }

    .laurel .leaf {
        fill: currentColor;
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

    /* A narrow panel (phones and tablets): the panels stack in the same order and the button
       stays on screen at the foot of the box. The two foot lines are dropped to fit. */
    @container lw-action (width < 56rem) {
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
        .order-row,
        .standing-row {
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
