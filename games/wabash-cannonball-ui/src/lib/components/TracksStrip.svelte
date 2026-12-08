<script lang="ts">
    import {
        DEVELOPMENT_CUBES,
        INDUSTRIAL_CITIES,
        INDUSTRIAL_CITY_TRACKS,
        mapHex
    } from '@tabletop/wabash-cannonball'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { decisionLabel } from '$lib/utils/decisions.js'

    // The tracks as tiles, each a name and a value over a meter, in two panels: the
    // Actions (the three Decisions, pressed here while the player picks one) and the Development
    // (the industrial cities and the cubes). On a desktop both sit in one strip above the map
    // (`strip`); on a phone the Actions sit in the game column (`actions`) and the Development at
    // the top of the pane at the end of the row (`development`).
    let { layout }: { layout: 'strip' | 'actions' | 'development' } = $props()

    const gameSession = getGameSession()

    type IndustryRow = { city: string; name: string; values: readonly number[]; at: number }

    // A Decision's track: one segment per time it may be taken before End, the last of them End.
    function steps(end: number): number[] {
        return Array.from({ length: end }, (_, index) => index)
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

    // The Decisions are pressed on their tiles while the player chooses one, and stay pressable
    // once one is staged, so a change of mind is one press on another; the staged one is marked
    // until it is sent or undone, and one still running stays marked until it ends.
    const picking = $derived(gameSession.choosingDecision)
</script>

{#snippet actionsPanel()}
    <div class="group actions" role="group" aria-label="Actions">
        {#each gameSession.decisions as row (row.decision)}
            {@const staged = gameSession.stagedDecision === row.decision}
            {@const sent = !staged && gameSession.activeDecision === row.decision}
            {#snippet tile()}
                <span class="face">
                    <span class="head">
                        <span class="name">{row.decision}</span>
                        <span class="value">
                            {#if !row.available}
                                End
                            {:else}
                                {row.marker + (staged ? 1 : 0)}<span class="of">/{row.end}</span>
                            {/if}
                        </span>
                    </span>
                    <span class="meter" aria-hidden="true">
                        {#each steps(row.end) as step (step)}
                            <span
                                class="seg"
                                class:end={step === row.end - 1}
                                class:done={step < row.marker}
                                class:next={step === row.marker}
                            ></span>
                        {/each}
                    </span>
                </span>
            {/snippet}
            {#if picking}
                <button
                    type="button"
                    class="tile decision"
                    class:staged
                    class:off={!row.available}
                    aria-label={decisionLabel(row)}
                    aria-pressed={staged}
                    disabled={!row.available || !gameSession.canAct}
                    onclick={() => gameSession.chooseDecision(row.decision)}
                >
                    {@render tile()}
                </button>
            {:else}
                <div
                    class="tile decision"
                    class:staged={staged || sent}
                    class:sent
                    class:off={!row.available}
                    role="group"
                    aria-label={decisionLabel(row)}
                >
                    {@render tile()}
                </div>
            {/if}
        {/each}
    </div>
{/snippet}

{#snippet developmentPanel()}
    <div class="group development" role="group" aria-label="Development">
        {#each industry as row (row.city)}
            <div class="tile city" role="group" aria-label="{row.name}, {row.values[row.at]}">
                <span class="head">
                    <span class="name">{row.name}</span>
                </span>
                <span class="meter scale" aria-hidden="true">
                    {#each row.values as value, step (step)}
                        <span class="tick" class:at={step === row.at} class:past={step < row.at}
                            >{value}</span
                        >
                    {/each}
                </span>
            </div>
        {/each}
        <div class="tile supply-tile" role="group" aria-label="{cubesLeft} development cubes left">
            <span class="head">
                <span class="name">Cubes</span>
                <span class="value">{cubesLeft}<span class="of">/{DEVELOPMENT_CUBES}</span></span>
            </span>
            <span class="meter supply" aria-hidden="true">
                <span class="fill" style:width="{(cubesLeft / DEVELOPMENT_CUBES) * 100}%"></span>
            </span>
        </div>
    </div>
{/snippet}

<section
    class="strip"
    class:phone-actions={layout === 'actions'}
    aria-label={layout === 'development' ? 'Development' : 'Tracks'}
>
    {#if layout !== 'development'}
        {@render actionsPanel()}
    {/if}
    {#if layout !== 'actions'}
        {@render developmentPanel()}
    {/if}
</section>

<style>
    /* The instrument strip: two panels, the Actions and the Development (the cities
       and the cubes), each a grid of tiles split by hairlines, the grid's gaps over the edge
       colour. Side by side on a wide frame, stacked below that. */
    .strip {
        display: grid;
        gap: 8px;
        color: var(--wc-ink);
    }

    .strip .group {
        display: grid;
        gap: 1px;
        overflow: hidden;
        border-radius: var(--wc-radius);
        background: var(--wc-edge);
    }

    .tile {
        display: flex;
        flex-direction: column;
        gap: 7px;
        justify-content: center;
        min-width: 0;
        padding: 9px 14px 11px;
        background: var(--wc-panel);
        text-align: left;
    }

    /* The Development panel on the table's darker cream, so it never reads as an Action. */
    .development .tile {
        background: var(--wc-board-frame);
    }

    /* On the darker cream the empty cells are lighter than the panel, not darker. */
    .development .tick,
    .development .supply {
        background: var(--wc-track-empty-light);
    }

    .development .tick.past {
        background: var(--wc-track-past-light);
    }

    /* Narrow: each Decision a row of its own; the cities and the cubes two to a row. */
    .actions {
        grid-template-columns: minmax(0, 1fr);
    }

    .development {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    /* Medium: the Decisions in one row, the cities and the cubes in the next. No tile is ever
       narrower than its name and value, so none is cut off. */
    @container (min-width: 560px) {
        .actions {
            grid-template-columns: repeat(3, minmax(max-content, 1fr));
        }

        .development {
            grid-template-columns:
                minmax(max-content, 7fr) repeat(2, minmax(max-content, 4.5fr))
                minmax(max-content, 5fr);
        }
    }

    /* Wide: the two panels side by side, once both fit their tiles' names whole. */
    @container (min-width: 1060px) {
        .strip {
            grid-template-columns: minmax(max-content, 20fr) minmax(max-content, 19fr);
        }
    }

    .head {
        display: flex;
        gap: 8px;
        align-items: baseline;
        justify-content: space-between;
        white-space: nowrap;
    }

    .tile .name {
        overflow: hidden;
        font-size: 14px;
        font-weight: 600;
        text-overflow: ellipsis;
    }

    .value {
        font-size: 15px;
        font-variant-numeric: tabular-nums;
        font-weight: 700;
    }

    .of {
        color: var(--wc-muted);
        font-weight: 500;
    }

    .meter {
        display: flex;
        gap: 3px;
        height: 10px;
    }

    /* A Decision's track: a segment per time it may be taken, filled as it is; the last, End,
       in red. */
    .seg {
        flex: 1;
        border-radius: 2px;
        background: var(--wc-track-empty);
    }

    .seg.done {
        background: var(--wc-tan);
    }

    .seg.end {
        background: var(--wc-track-end);
    }

    .seg.end.done {
        background: var(--wc-stamp);
    }

    .face {
        display: flex;
        flex-direction: column;
        gap: 7px;
    }

    /* While the player picks: the Decisions' tiles turn gold, the colour of what may be picked,
       and each holds a raised key to press. Pointing at one deepens its key's edge and lights
       the box its cube would move to. */
    button.tile {
        padding: 5px;
        background: var(--wc-pick-tray);
        color: inherit;
        font: inherit;
        cursor: pointer;
    }

    button.tile .face {
        padding: 4px 9px 6px;
        border: 1px solid var(--wc-pick-key-edge);
        border-radius: 5px;
        background: var(--wc-pick-key);
        box-shadow: 0 2px 0 var(--wc-pick-key-edge);
    }

    button.tile:enabled:hover .face {
        border-color: var(--wc-ink-soft);
        background: var(--wc-pick-key-hover);
        box-shadow: 0 2px 0 var(--wc-ink-soft);
    }

    button.tile:enabled:active .face {
        box-shadow: none;
        transform: translateY(2px);
    }

    button.tile:focus-visible {
        outline: none;
    }

    button.tile:focus-visible .face {
        outline: 2px solid var(--wc-ink);
        outline-offset: 1px;
    }

    /* The segment a press would fill: the filled gold, ringed in ink so it reads as to come. */
    button.tile:not(.staged):enabled:hover .seg.next,
    button.tile:not(.staged):focus-visible .seg.next {
        background: var(--wc-gold-fill);
        box-shadow: inset 0 0 0 1.5px var(--wc-ink);
    }

    /* The staged Decision among the keys: dark, as a chosen one is, with no key of its own. */
    /* Dark while a save is in flight too, when every key is disabled. */
    button.tile.staged,
    button.tile.staged:disabled {
        background: var(--wc-ink);
        cursor: default;
    }

    button.tile.staged:disabled .face {
        border-color: transparent;
        background: transparent;
        box-shadow: none;
    }

    button.tile.staged .face,
    button.tile.staged:enabled:hover .face {
        border-color: transparent;
        background: transparent;
        box-shadow: none;
    }

    /* A Decision at End while the others are picked: no key, just the greyed track. */
    button.tile:disabled {
        background: var(--wc-panel);
        cursor: default;
    }

    button.tile:disabled .face {
        border-color: transparent;
        background: transparent;
        box-shadow: none;
    }

    .tile.staged {
        background: var(--wc-ink);
        color: var(--wc-panel);
    }

    .tile.staged .of {
        color: var(--wc-muted-on-dark);
    }

    .tile.staged .seg {
        background: var(--wc-track-on-dark);
    }

    .tile.staged .seg.done {
        background: var(--wc-tan);
    }

    .tile.staged .seg.end {
        background: var(--wc-track-end);
    }

    .tile.staged .seg.end.done {
        background: var(--wc-stamp);
    }

    /* A chosen Decision shows its next segment filled already, red if it is End. */
    .tile.staged:not(.sent) .seg.next {
        background: var(--wc-tan);
    }

    .tile.staged:not(.sent) .seg.next.end {
        background: var(--wc-stamp);
    }

    .tile.off {
        color: var(--wc-disabled);
    }

    /* A running Decision whose marker reached End keeps the chosen tile's light text. */
    .tile.staged.off {
        color: var(--wc-muted-on-dark);
    }

    /* A Decision at End: every segment filled, End in red, only its name and count greyed. */

    /* A city's track: its values in a row of equal cells, the city's value filled. */
    .scale {
        gap: 2px;
        height: 18px;
    }

    .tick {
        display: grid;
        flex: 1;
        place-items: center;
        border-radius: 3px;
        background: var(--wc-pill);
        color: var(--wc-muted);
        font-size: 11px;
        font-variant-numeric: tabular-nums;
        font-weight: 600;
        line-height: 1;
    }

    .tick.past {
        background: var(--wc-track-empty);
        color: var(--wc-track-past-figure);
    }

    .tick.at {
        background: var(--wc-tan);
        color: var(--wc-ink);
        font-weight: 800;
    }

    /* The cubes left, as a bar of the supply. */
    .supply {
        overflow: hidden;
        border-radius: 3px;
        background: var(--wc-track-empty);
    }

    .supply .fill {
        border-radius: 3px;
        background: var(--wc-development);
    }

    /* A phone's Actions: always the three Decisions in one row, each tile its name over its
       meter and its place, so "Capitalization" keeps a line of its own. */
    .phone-actions .actions {
        grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .phone-actions .tile {
        gap: 5px;
        padding: 7px 9px 8px;
    }

    .phone-actions button.tile {
        padding: 4px;
    }

    .phone-actions button.tile .face {
        padding: 3px 6px 5px;
    }

    /* The name on its own line, then the meter with the place at its right. */
    .phone-actions .face {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 5px 6px;
        align-items: center;
    }

    .phone-actions .head {
        display: contents;
    }

    .phone-actions .tile .name {
        grid-column: 1 / -1;
        font-size: 12.5px;
    }

    .phone-actions .meter {
        grid-row: 2;
        grid-column: 1;
        height: 8px;
    }

    .phone-actions .value {
        grid-row: 2;
        grid-column: 2;
        font-size: 12.5px;
        line-height: 1;
    }
</style>
