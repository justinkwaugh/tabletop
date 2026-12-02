<script lang="ts">
    import type { Decision, HydratedWabashGameState } from '@tabletop/wabash-cannonball'
    import { prefersReducedMotion } from 'svelte/motion'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { decisionLabel } from '$lib/utils/decisions.js'

    // Each Decision as a solid button with its name, then its track: a square per box before End,
    // the End box, and the marker cube on the box its marker stands on. A press slides the cube
    // one box right and stages the Decision when the slide ends.
    const gameSession = getGameSession()

    // The last press: the Decision and the state it was pressed on.
    let pressed: { decision: Decision; state: HydratedWabashGameState } | undefined = $state.raw()

    // The Decision whose cube is sliding to its next box; until it is staged no choice is offered.
    // A new state presented meanwhile ends the slide, as it clears a staged Decision.
    const sliding = $derived(
        pressed?.state === gameSession.gameState ? pressed.decision : undefined
    )

    // The most boxes a track has, End included. On a phone every track takes that width, so the
    // three buttons share one width.
    const most = $derived(Math.max(...gameSession.decisions.map((view) => view.end + 1)))

    function boxes(end: number): number[] {
        return Array.from({ length: end + 1 }, (_, box) => box)
    }

    function choose(decision: Decision) {
        if (prefersReducedMotion.current) {
            gameSession.chooseDecision(decision)
        } else {
            pressed = { decision, state: gameSession.gameState }
        }
    }

    // The cube has reached its next box: stage the Decision, as a press with no slide does. Where
    // the table can no longer act the session stages nothing and the row returns to rest.
    function slid(event: TransitionEvent, decision: Decision) {
        if (event.propertyName !== 'transform' || sliding !== decision) return
        pressed = undefined
        gameSession.chooseDecision(decision)
    }
</script>

<div class="decisions" style:--most={most}>
    {#each gameSession.decisions as view (view.decision)}
        <div
            class="group"
            class:off={!view.available}
            class:chosen={sliding === view.decision}
            class:dim={sliding !== undefined && sliding !== view.decision}
            data-decision={view.decision}
            style:--marker={view.marker}
        >
            <button
                type="button"
                class="decision"
                aria-label={decisionLabel(view)}
                disabled={!view.available || !gameSession.canAct || sliding !== undefined}
                onclick={() => choose(view.decision)}>{view.decision}</button
            >
            <span class="track" aria-hidden="true">
                {#each boxes(view.end) as box (box)}
                    <span
                        class="box"
                        class:end={box === view.end}
                        class:next={box === view.marker + 1}
                        >{#if box === view.end}E{/if}</span
                    >
                {/each}
                <span class="trail"></span>
                <span class="cube" ontransitionend={(event) => slid(event, view.decision)}></span>
            </span>
        </div>
    {/each}
</div>

<style>
    .decisions {
        --box: 24px;
        --gap: 3px;
        --pitch: calc(var(--box) + var(--gap));
        --inset: 2px;
        --slide: 650ms cubic-bezier(0.3, 0.1, 0.2, 1);

        display: flex;
        flex-wrap: wrap;
        gap: 8px 18px;
        padding: 8px 14px;
    }

    .group {
        display: flex;
        gap: 8px;
        align-items: center;
    }

    /* A solid button: the Decision's name and a chevron. */
    .decision {
        display: flex;
        gap: 10px;
        align-items: center;
        min-height: 34px;
        padding: 0 12px;
        border: 1.5px solid var(--wc-rule);
        border-radius: 2px;
        background: var(--wc-panel);
        color: var(--wc-ink);
        font-size: 15px;
        font-weight: 700;
        white-space: nowrap;
    }

    /* The chevron: two edges of a small square, turned to point right, in the text's colour. */
    .decision::after {
        flex: none;
        width: 6px;
        height: 6px;
        margin: 0 2px 0 auto;
        border-right: 2px solid;
        border-bottom: 2px solid;
        color: var(--wc-muted);
        content: '';
        transform: rotate(-45deg);
    }

    /* While a save is in flight, and for a Decision at End. */
    .decision:disabled {
        border-color: var(--wc-line);
        background: var(--wc-disabled-fill);
        color: var(--wc-disabled);
        cursor: default;
    }

    .decision:disabled::after {
        color: var(--wc-disabled);
    }

    .track {
        position: relative;
        display: flex;
        flex: none;
        gap: var(--gap);
    }

    .box {
        box-sizing: border-box;
        width: var(--box);
        height: var(--box);
        border: 1.5px solid var(--wc-line);
        border-radius: 2px;
        background: var(--wc-pill);
    }

    .box.end {
        display: grid;
        place-items: center;
        border-color: var(--wc-ink);
        background: var(--wc-panel);
        color: var(--wc-ink);
        font-size: 11px;
        font-weight: 700;
        line-height: 1;
    }

    /* The marker cube, drawn as on the map's track panel. */
    .cube {
        position: absolute;
        top: var(--inset);
        left: calc(var(--marker) * var(--pitch) + var(--inset));
        box-sizing: border-box;
        width: calc(var(--box) - 2 * var(--inset));
        height: calc(var(--box) - 2 * var(--inset));
        border: 1px solid var(--wc-ink);
        border-radius: 2px;
        background: var(--wc-tan);
        transition: transform var(--slide);
    }

    /* A short gold trail from the cube's box to the next, drawn as the cube slides. */
    .trail {
        position: absolute;
        top: calc(var(--box) / 2 - 1px);
        left: calc(var(--marker) * var(--pitch) + var(--box) / 2);
        width: var(--pitch);
        height: 2px;
        background: var(--wc-gold);
        transform: scaleX(0);
        transform-origin: left;
        transition: transform var(--slide);
    }

    /* Pointing at a Decision lights its next box; the chosen one keeps it lit as its cube slides. */
    .decision:focus-visible,
    .chosen .decision:disabled {
        border-color: var(--wc-ink);
        background: var(--wc-ink);
        color: var(--wc-panel);
    }

    .decision:focus-visible::after,
    .chosen .decision:disabled::after {
        color: var(--wc-panel);
    }

    .decision:focus-visible + .track .next,
    .chosen .next {
        border-color: var(--wc-gold);
        box-shadow: 0 0 0 2px var(--wc-gold-fill);
    }

    @media (hover: hover) {
        .decision:enabled:hover {
            background: var(--wc-ink);
            color: var(--wc-panel);
        }

        .decision:enabled:hover::after {
            color: var(--wc-panel);
        }

        .decision:enabled:hover + .track .next {
            border-color: var(--wc-gold);
            box-shadow: 0 0 0 2px var(--wc-gold-fill);
        }
    }

    .chosen .cube {
        transform: translateX(var(--pitch));
    }

    .chosen .trail {
        transform: scaleX(1);
    }

    /* A Decision at End: greyed, its cube in the End box. */
    .off .box {
        border-color: var(--wc-line);
        background: var(--wc-disabled-fill);
        color: var(--wc-disabled);
    }

    .off .cube {
        border-color: var(--wc-disabled);
        background: color-mix(in srgb, var(--wc-tan) 45%, transparent);
    }

    /* The two Decisions not chosen dim in alpha colours while the cube slides. */
    .dim .decision:disabled {
        border-color: color-mix(in srgb, var(--wc-rule) 35%, transparent);
        background: var(--wc-panel);
        color: color-mix(in srgb, var(--wc-ink) 40%, transparent);
    }

    .dim .decision:disabled::after {
        color: color-mix(in srgb, var(--wc-muted) 40%, transparent);
    }

    .dim .box {
        border-color: color-mix(in srgb, var(--wc-line) 45%, transparent);
        background: color-mix(in srgb, var(--wc-pill) 45%, transparent);
        color: color-mix(in srgb, var(--wc-ink) 40%, transparent);
    }

    .dim .cube {
        border-color: color-mix(in srgb, var(--wc-ink) 40%, transparent);
        background: color-mix(in srgb, var(--wc-tan) 45%, transparent);
    }

    /* Phones: three stacked rows, the buttons one width, each track the longest track's width. */
    @media (max-width: 639px) {
        .decisions {
            --box: 20px;

            flex-direction: column;
            flex-wrap: nowrap;
            gap: 6px;
            padding: 8px 10px;
        }

        .decision {
            flex: 1 1 0;
            min-width: 0;
            font-size: 14px;
        }

        .track {
            width: calc(var(--most) * var(--pitch) - var(--gap));
        }
    }
</style>
