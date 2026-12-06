<script lang="ts">
    import { WINNING_CASH } from '@tabletop/locomotive-werks'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { CashLine } from '$lib/model/session.svelte.js'
    import PlayerChip from './PlayerChip.svelte'

    // Cash after taxes, round by round, every player on one chart in their seat colour, with
    // gridlines at $0, $100 and $200, a dashed line at the cash that ends the game, R1 to the last
    // round beneath, and beside it a key of final cash in standings order. The chart takes the
    // width its column leaves it; its labels stay 12 px.
    let { lines }: { lines: CashLine[] } = $props()

    const gameSession = getGameSession()

    const HEIGHT = 132
    // The y-axis labels' width, and room at the right for the end dots.
    const LEFT = 40
    const RIGHT = 6
    const GRID = [0, 100, 200]

    let width = $state(0)

    const rounds = $derived(lines[0]?.cash.length ?? 0)
    // The scale runs to $360, or higher when someone's cash went past it.
    const top = $derived(
        Math.max(360, Math.ceil(Math.max(...lines.flatMap((line) => line.cash)) / 60) * 60)
    )

    function x(round: number): number {
        return rounds > 1 ? LEFT + (round * (width - LEFT - RIGHT)) / (rounds - 1) : LEFT
    }

    function y(cash: number): number {
        return 4 + (HEIGHT - 12) * (1 - cash / top)
    }

    function points(cash: number[]): string {
        return cash.map((value, round) => `${x(round).toFixed(1)},${y(value).toFixed(1)}`).join(' ')
    }

    // The winner's line is drawn last, on top.
    const drawn = $derived(lines.toReversed())
</script>

<div class="cash-by-round">
    <div class="plot" bind:clientWidth={width}>
        {#if width > 0}
            <svg
                {width}
                height={HEIGHT}
                viewBox="0 0 {width} {HEIGHT}"
                role="img"
                aria-label="Cash after taxes, rounds 1 to {rounds}"
            >
                {#each GRID as cash (cash)}
                    <line class="grid" x1={LEFT} x2={width} y1={y(cash)} y2={y(cash)}></line>
                    <text class="value" x={LEFT - 4} y={y(cash) + 4}>${cash}</text>
                {/each}
                <line class="goal" x1={LEFT} x2={width} y1={y(WINNING_CASH)} y2={y(WINNING_CASH)}
                ></line>
                <text class="value goal-value" x={LEFT - 4} y={y(WINNING_CASH) + 4}
                    >${WINNING_CASH}</text
                >
                {#each drawn as line (line.playerId)}
                    {@const paint = gameSession.seatPaint(line.playerId)}
                    {@const last = line.cash.at(-1) ?? 0}
                    {#if paint.edge}
                        <!-- A seat drawn white runs on a casing of its edge ink. -->
                        <polyline
                            class="casing"
                            data-player={line.playerId}
                            points={points(line.cash)}
                            style:stroke={paint.edge}
                        ></polyline>
                    {/if}
                    <polyline
                        class="line"
                        data-player={line.playerId}
                        points={points(line.cash)}
                        style:stroke={paint.fill}
                    ></polyline>
                    <circle
                        class="end"
                        data-player={line.playerId}
                        cx={x(rounds - 1)}
                        cy={y(last)}
                        r="3.5"
                        style:fill={paint.fill}
                        style:stroke={paint.edge}
                    ></circle>
                {/each}
            </svg>
        {/if}
        <div class="rounds" style:padding-left="{LEFT}px" aria-hidden="true">
            <span>R1</span>{#if rounds > 1}<span>R{rounds}</span>{/if}
        </div>
    </div>
    <ol class="key" aria-label="Final cash">
        {#each lines as line (line.playerId)}
            {@const cash = line.cash.at(-1) ?? 0}
            <li aria-label="{gameSession.getPlayerName(line.playerId)} ${cash}">
                <PlayerChip playerId={line.playerId} size={24} />
                <span class="px">${cash}</span>
            </li>
        {/each}
    </ol>
</div>

<style>
    .cash-by-round {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding-top: 6px;
    }

    .plot {
        flex: 1;
        min-width: 0;
    }

    svg {
        display: block;
        overflow: visible;
    }

    .grid {
        stroke: #d5dee5;
        stroke-width: 1;
    }

    .goal {
        stroke: #46596b;
        stroke-width: 1.2;
        stroke-dasharray: 4 3;
    }

    .value {
        fill: #5d6f7f;
        font-family: 'LW Baskerville', Georgia, serif;
        font-size: 12px;
        text-anchor: end;
    }

    .goal-value {
        fill: #46596b;
        font-weight: 700;
    }

    .casing {
        fill: none;
        stroke-width: 4.6;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .line {
        fill: none;
        stroke-width: 2.2;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .end {
        stroke: #f7f9fb;
        stroke-width: 1.5;
    }

    .rounds {
        display: flex;
        justify-content: space-between;
        color: #46596b;
        font-size: 12px;
        font-style: italic;
        line-height: 1.4;
    }

    .key {
        display: flex;
        flex: none;
        flex-direction: column;
        gap: 8px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .key li {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .px {
        font-family: 'LW Abril', Georgia, serif;
        font-size: 17px;
        line-height: 1;
    }
</style>
