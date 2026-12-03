<script lang="ts">
    import {
        Decision,
        INDUSTRIAL_CITIES,
        INDUSTRIAL_CITY_TRACKS,
        mapHex
    } from '@tabletop/wabash-cannonball'
    import type { DecisionView } from '$lib/model/session.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // The tracks, in one of three places: on a desktop frame, the decision track with the
    // development cubes in a panel at its top left, and the industrial city tracks in a panel at
    // its bottom left; on a phone, one block at the top of the pane at the end of the row. Short
    // labels keep the full names as accessible names.
    let { layout }: { layout: 'decisions' | 'industry' | 'phone' } = $props()

    const gameSession = getGameSession()

    const SHORT: Record<Decision, string> = {
        [Decision.Capitalization]: 'Cap',
        [Decision.Development]: 'Dev',
        [Decision.Expansion]: 'Exp'
    }

    type IndustryRow = { city: string; name: string; values: readonly number[]; at: number }

    function steps(end: number): number[] {
        return Array.from({ length: end + 1 }, (_, index) => index)
    }

    const industry: IndustryRow[] = $derived(
        INDUSTRIAL_CITIES.map((city) => ({
            city,
            name: mapHex(city).name ?? city,
            values: INDUSTRIAL_CITY_TRACKS[city],
            at: gameSession.gameState.industry[city]
        }))
    )
    const cubesLeft = $derived(gameSession.gameState.developmentCubesLeft())
</script>

{#snippet decisionRow(row: DecisionView)}
    <div class="track-row" role="group" aria-label={row.decision}>
        <span class="label" aria-hidden="true">{SHORT[row.decision]}</span>
        {#each steps(row.end) as step (step)}
            <span class="box" class:end={step === row.end}>
                {#if step === row.marker}
                    <span class="marker"></span>
                {/if}
                {#if step === row.end}
                    <span class="word" aria-hidden="true">E</span>
                    <span class="sr-only">End</span>
                {/if}
            </span>
        {/each}
    </div>
{/snippet}

{#snippet industryRow(row: IndustryRow)}
    <div class="track-row" role="group" aria-label={row.name}>
        <span class="label city" aria-hidden="true">{row.name}</span>
        {#each row.values as value, step (step)}
            <span class="box num" class:at={step === row.at}>{value}</span>
        {/each}
    </div>
{/snippet}

{#snippet cubes()}
    <div class="cubes">
        <span class="cube"></span>
        <b>{cubesLeft}</b>
        <span>Development Cubes</span>
    </div>
{/snippet}

{#if layout === 'decisions'}
    <section class="tracks panel" aria-label="Decision track">
        {#each gameSession.decisions as row (row.decision)}
            {@render decisionRow(row)}
        {/each}
        {@render cubes()}
    </section>
{:else if layout === 'industry'}
    <section class="tracks panel" aria-label="Industrial city tracks">
        {#each industry as row (row.city)}
            {@render industryRow(row)}
        {/each}
    </section>
{:else}
    <section class="tracks phone" aria-label="Tracks">
        <div class="line">
            {#each gameSession.decisions as row (row.decision)}
                {@render decisionRow(row)}
            {/each}
        </div>
        <div class="line">
            {#each industry.slice(0, 2) as row (row.city)}
                {@render industryRow(row)}
            {/each}
        </div>
        <div class="line">
            {#each industry.slice(2) as row (row.city)}
                {@render industryRow(row)}
            {/each}
            {@render cubes()}
        </div>
    </section>
{/if}

<style>
    /* A certificate frame round each panel and the phone's block. */
    .tracks {
        border: 1px solid var(--wc-rule);
        border-radius: 2px;
        background: var(--wc-panel);
        box-shadow: var(--wc-certificate);
        color: var(--wc-ink-soft);
        font-size: 12px;
        line-height: 16px;
    }

    /* A small panel over the map's frame: rows stacked. */
    .panel {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 5px 8px;
    }

    /* The phone's block: three lines, each wrapping only if it must. */
    .phone {
        display: flex;
        flex-direction: column;
        gap: 3px;
        padding: 5px 8px;
    }

    .line {
        display: flex;
        flex-wrap: wrap;
        gap: 2px 10px;
        align-items: center;
    }

    .track-row {
        display: flex;
        gap: 2px;
        align-items: center;
        min-height: 16px;
    }

    .label {
        margin-right: 3px;
        color: var(--wc-ink);
        font-size: 11.5px;
        font-weight: 700;
    }

    .panel .label {
        min-width: 26px;
    }

    .panel .city {
        min-width: 64px;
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

    .cubes {
        display: flex;
        gap: 5px;
        align-items: center;
    }

    .panel .cubes {
        margin-top: 2px;
    }

    .cubes b {
        color: var(--wc-ink);
    }

    /* The phone's boxes are a little smaller, so each line fits a 375 px phone. */
    .phone .line {
        gap: 2px 7px;
    }

    .phone .box {
        min-width: 11px;
        height: 12px;
    }

    .phone .label {
        margin-right: 2px;
        font-size: 11px;
    }

    .cube {
        width: 11px;
        height: 11px;
        border: 1px solid var(--wc-ink);
        border-radius: 2px;
        background: var(--wc-development);
    }
</style>
