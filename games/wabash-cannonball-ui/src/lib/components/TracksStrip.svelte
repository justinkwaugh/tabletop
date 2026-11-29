<script lang="ts">
    import {
        DEVELOPMENT_CUBES,
        INDUSTRIAL_CITIES,
        INDUSTRIAL_CITY_TRACKS,
        mapHex
    } from '@tabletop/wabash-cannonball'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { INCOME_TRACK_TOP, incomeTrack } from '$lib/utils/ledgers.js'
    import { RAILROAD_STYLE } from '$lib/utils/railroadStyle.js'

    const gameSession = getGameSession()

    const MARKED_EVERY = 5

    function steps(end: number): number[] {
        return Array.from({ length: end + 1 }, (_, index) => index)
    }

    const industry = $derived(
        INDUSTRIAL_CITIES.map((city) => ({
            city,
            name: mapHex(city).name,
            values: INDUSTRIAL_CITY_TRACKS[city],
            at: gameSession.gameState.industry[city]
        }))
    )
    const cubesLeft = $derived(gameSession.gameState.developmentCubesLeft())
    const cubes = Array.from({ length: DEVELOPMENT_CUBES }, (_, index) => index)
    const income = $derived(incomeTrack(gameSession.gameState))
</script>

<div class="strip">
    <section class="decisions">
        <h3>Decisions</h3>
        {#each gameSession.decisions as row (row.decision)}
            <div class="track-row">
                <span class="label">{row.decision}</span>
                {#each steps(row.end) as step (step)}
                    <span class="box" class:end={step === row.end} class:start={step === 0}>
                        {#if step === row.marker}
                            <span class="marker"></span>
                        {/if}
                        {#if step === 0}
                            <span class="word">Start</span>
                        {:else if step === row.end}
                            <span class="word">End</span>
                        {/if}
                    </span>
                {/each}
            </div>
        {/each}
    </section>
    <section class="industry">
        <h3>Industrial cities</h3>
        {#each industry as row (row.city)}
            <div class="track-row">
                <span class="label">{row.name}</span>
                {#each row.values as value, step (step)}
                    <span class="box num" class:at={step === row.at}>{value}</span>
                {/each}
            </div>
        {/each}
    </section>
    <section class="development">
        <h3>Development cubes</h3>
        <div class="dots">
            {#each cubes as cube (cube)}
                <span class="dot" class:used={cube >= cubesLeft}></span>
            {/each}
        </div>
        <div class="count">{cubesLeft} left</div>
        <h3 class="dividends">
            General Dividends <b>{gameSession.gameState.generalDividends}</b>
        </h3>
    </section>
    <section class="income">
        <h3>Income</h3>
        <div class="cells">
            {#each income.cells as cell (cell.value)}
                <span class="cell" class:marked={cell.value % MARKED_EVERY === 0}>
                    <span class="stack">
                        {#each cell.railroadIds as railroadId (railroadId)}
                            <span
                                class="income-marker"
                                style:background={RAILROAD_STYLE[railroadId].fill}
                                aria-label={RAILROAD_STYLE[railroadId].short}
                            ></span>
                        {/each}
                    </span>
                    <span class="value">{cell.value}</span>
                </span>
            {/each}
            <span class="cell plus">
                <span class="stack">
                    {#each income.over as entry (entry.railroadId)}
                        <span class="over">
                            <span
                                class="income-marker"
                                style:background={RAILROAD_STYLE[entry.railroadId].fill}
                                aria-label={RAILROAD_STYLE[entry.railroadId].short}
                            ></span>
                            {entry.income}
                        </span>
                    {/each}
                </span>
                <span class="value">{INCOME_TRACK_TOP}+</span>
            </span>
        </div>
    </section>
</div>

<style>
    .strip {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 22px;
        margin: 8px 8px 0;
        padding: 8px 10px;
        border: 1.5px solid var(--wc-line);
        border-radius: 8px;
        background: var(--wc-panel);
        font-size: 12px;
    }

    h3 {
        margin: 0 0 3px;
        color: var(--wc-muted);
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }

    .track-row {
        display: flex;
        gap: 3px;
        align-items: center;
        min-height: 20px;
    }

    .label {
        width: 92px;
        color: var(--wc-ink-soft);
    }

    .box {
        position: relative;
        display: grid;
        place-items: center;
        min-width: 22px;
        height: 18px;
        padding: 0 3px;
        border: 1.2px solid var(--wc-disabled);
        border-radius: 3px;
        background: var(--wc-pill);
        color: var(--wc-hex-figure);
        font-size: 9.5px;
    }

    .box.end {
        border: 2px solid var(--wc-ink-soft);
        color: var(--wc-ink);
        font-weight: 700;
    }

    .word {
        position: relative;
    }

    .marker {
        position: absolute;
        inset: 2px;
        border: 1.3px solid var(--wc-tan-line);
        border-radius: 2px;
        background: var(--wc-tan);
    }

    .box.num {
        min-width: 20px;
        color: var(--wc-ink-soft);
        font-size: 11px;
    }

    .box.num.at {
        border: 1.6px solid var(--wc-tan-line);
        background: var(--wc-tan);
        color: var(--wc-ink);
        font-weight: 800;
    }

    .dots {
        display: grid;
        grid-template-columns: repeat(10, 12px);
        gap: 3px;
    }

    .dot {
        width: 12px;
        height: 12px;
        border: 1.3px solid var(--wc-panel);
        border-radius: 50%;
        background: var(--wc-development);
    }

    .dot.used {
        border: 1.3px dashed var(--wc-disabled);
        background: var(--wc-panel);
    }

    .count {
        margin-top: 2px;
        color: var(--wc-ink-soft);
    }

    .dividends {
        margin-top: 8px;
    }

    .dividends b {
        margin-left: 6px;
        color: var(--wc-ink);
        font-size: 13px;
        letter-spacing: 0;
    }

    .income {
        flex: 1 0 100%;
    }

    .cells {
        display: flex;
        flex-wrap: wrap;
    }

    .cell {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-end;
        flex: 1 1 0;
        min-width: 0;
        min-height: 30px;
        border-bottom: 1.2px solid var(--wc-disabled);
    }

    .stack {
        display: flex;
        flex-direction: column-reverse;
        gap: 1px;
        align-items: center;
    }

    .income-marker {
        width: 9px;
        height: 9px;
        border: 1px solid var(--wc-ink);
        border-radius: 1.5px;
    }

    .value {
        color: var(--wc-hex-figure);
        font-size: 8.5px;
        line-height: 12px;
    }

    .marked .value,
    .plus .value {
        color: var(--wc-ink);
        font-weight: 700;
    }

    .plus {
        flex: 0 0 auto;
        min-width: 26px;
    }

    .over {
        display: inline-flex;
        gap: 2px;
        align-items: center;
        font-size: 9px;
        font-weight: 700;
    }

    @media (max-width: 639px) {
        .strip {
            flex-direction: column;
        }

        .cell {
            flex: 0 0 calc(100% / 17);
        }

        .plus {
            flex: 0 0 auto;
        }
    }
</style>
