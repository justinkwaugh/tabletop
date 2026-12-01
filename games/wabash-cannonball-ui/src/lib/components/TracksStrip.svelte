<script lang="ts">
    import {
        Decision,
        INDUSTRIAL_CITIES,
        INDUSTRIAL_CITY_TRACKS,
        mapHex
    } from '@tabletop/wabash-cannonball'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // Compact: the phone's block under the map, with short labels that keep the full names.
    let { compact = false }: { compact?: boolean } = $props()

    const gameSession = getGameSession()

    const SHORT: Record<Decision, string> = {
        [Decision.Capitalization]: 'Cap',
        [Decision.Development]: 'Dev',
        [Decision.Expansion]: 'Exp'
    }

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
</script>

<section class="tracks" class:compact aria-label="Tracks">
    <div class="column">
        <div class="decisions">
            {#each gameSession.decisions as row (row.decision)}
                <div class="track-row" role="group" aria-label={row.decision}>
                    <span class="label" aria-hidden="true"
                        >{compact ? SHORT[row.decision] : row.decision}</span
                    >
                    {#each steps(row.end) as step (step)}
                        <span class="box" class:end={step === row.end}>
                            {#if step === row.marker}
                                <span class="marker"></span>
                            {/if}
                            {#if step === row.end}
                                {#if compact}
                                    <span class="word" aria-hidden="true">E</span>
                                    <span class="sr-only">End</span>
                                {:else}
                                    <span class="word">End</span>
                                {/if}
                            {/if}
                        </span>
                    {/each}
                </div>
            {/each}
        </div>
        <div class="cubes">
            <span class="cube"></span>
            <b>{cubesLeft}</b>
            {#if compact}
                <span class="sr-only">cubes left</span>
            {:else}
                <span>cubes left</span>
            {/if}
        </div>
    </div>
    <div class="column">
        <div class="industry">
            {#each industry as row (row.city)}
                <div class="track-row" role="group" aria-label={row.name}>
                    <span class="label" aria-hidden="true">{row.name}</span>
                    {#each row.values as value, step (step)}
                        <span class="box num" class:at={step === row.at}>{value}</span>
                    {/each}
                </div>
            {/each}
        </div>
        <div class="dividends">
            {#if compact}
                <span aria-hidden="true">Dividends</span>
                <span class="sr-only">General Dividends</span>
            {:else}
                <span>General Dividends</span>
            {/if}
            <b>{gameSession.gameState.generalDividends}</b>
        </div>
    </div>
</section>

<style>
    /* Two columns side by side at their natural width; where the block is narrower, the second
       falls under the first. */
    .tracks {
        display: flex;
        flex: 0 1 auto;
        flex-wrap: wrap;
        gap: 2px 16px;
        align-content: start;
        padding: 6px 10px;
        border: 1.5px solid var(--wc-line);
        border-radius: 8px;
        background: var(--wc-panel);
        color: var(--wc-ink-soft);
        font-size: 12px;
        line-height: 16px;
    }

    .track-row {
        display: flex;
        gap: 2px;
        align-items: center;
        min-height: 17px;
    }

    .label {
        width: 84px;
    }

    .industry .label {
        width: 60px;
    }

    .box {
        position: relative;
        display: grid;
        place-items: center;
        min-width: 13px;
        height: 13px;
        border: 1px solid var(--wc-disabled);
        border-radius: 2px;
        background: var(--wc-pill);
        color: var(--wc-hex-figure);
        font-size: 8.5px;
        line-height: 1;
    }

    .box.end {
        padding: 0 2px;
        border: 1.5px solid var(--wc-ink-soft);
        color: var(--wc-ink);
        font-weight: 700;
    }

    .word {
        position: relative;
    }

    .marker {
        position: absolute;
        inset: 0;
        border: 1px solid var(--wc-ink);
        border-radius: 1.5px;
        background: var(--wc-tan);
    }

    .box.num.at {
        border: 1.3px solid var(--wc-ink);
        background: var(--wc-tan);
        color: var(--wc-ink);
        font-weight: 800;
    }

    .cubes,
    .dividends {
        display: flex;
        gap: 5px;
        align-items: center;
        margin-top: 3px;
    }

    .cubes b,
    .dividends b {
        color: var(--wc-ink);
    }

    .cube {
        width: 11px;
        height: 11px;
        border: 1px solid var(--wc-ink);
        border-radius: 2px;
        background: var(--wc-development);
    }

    /* The phone's block: every track row, then the cubes and General Dividends, wrapping in turn. */
    .tracks.compact {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 8px;
        padding: 5px 8px;
    }

    .compact .box {
        min-width: 12px;
        height: 12px;
    }

    .compact .column,
    .compact .decisions,
    .compact .industry {
        display: contents;
    }

    .compact .cubes {
        order: 1;
    }

    .compact .dividends {
        order: 2;
    }

    .compact .label,
    .compact .industry .label {
        width: auto;
        margin-right: 1px;
        color: var(--wc-ink);
        font-size: 11.5px;
        font-weight: 700;
    }

    .compact .cubes,
    .compact .dividends {
        margin-top: 0;
    }
</style>
