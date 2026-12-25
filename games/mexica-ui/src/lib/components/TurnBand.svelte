<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActionPanel from './ActionPanel.svelte'
    import ActionPoints from './ActionPoints.svelte'
    import Header from './Header.svelte'
    import { holdTallest } from './holdTallest.js'
    import PilliIcon from './PilliIcon.svelte'
    import ScoreBreakdown from './ScoreBreakdown.svelte'
    import SupplyTray from './SupplyTray.svelte'
    import UndoRedo from './UndoRedo.svelte'

    // The turn on a stone causeway across the lake: whose it is, what to do, the action points and,
    // where it is wide enough, the tools. Held at its tallest, so a line that wraps does not move
    // the board.
    let { wide, phone }: { wide: boolean; phone: boolean } = $props()

    const session = getGameSession()

    const figureId = $derived(
        session.ended
            ? session.gameState.winningPlayerIds[0]
            : session.gameState.turnManager.currentTurn()?.playerId
    )
</script>

<section
    class="band"
    class:wide
    class:scored={session.tellsScores}
    style:--fill={session.playerFill(figureId)}
    style:--ink={session.playerInk(figureId)}
>
    <div class="ground" {@attach holdTallest}>
        <span class="figure"><PilliIcon fill={session.playerFill(figureId)} size={80} /></span>
        <div class="words">
            <Header />
            <ActionPanel {phone} />
            {#if session.isActing}<div class="points"><ActionPoints /></div>{/if}
        </div>
        {#if session.tellsScores}
            <div class="scores"><ScoreBreakdown /></div>
        {:else if wide && session.isActing}
            <SupplyTray />
        {/if}
        <div class="ends">
            {#if session.isActing}
                <button
                    type="button"
                    class="end"
                    disabled={!session.canEndTurn}
                    onclick={() => session.endTurn()}>End turn</button
                >
            {/if}
            <UndoRedo {wide} />
        </div>
    </div>
</section>

<style>
    /* Brick banks round plastered paving, a course of headers showing at the near side. */
    .band {
        --foot: 9px;
        /* The lists and the question its buttons open are slabs of the same plaster. */
        --header-popover-border: 4px solid var(--mx-brick);
        --header-popover-radius: 5px;
        --header-popover-surface: var(--mx-plaster) var(--mx-plaster-image) 0 0 / 320px;
        --header-popover-text: var(--mx-ink);
        --header-popover-dim: var(--mx-ink-quiet);
        --header-popover-rule: var(--mx-panel-rule);
        --header-popover-hover: var(--mx-panel-hover);
        --header-popover-font: var(--mx-body);
        --header-popover-size: 16.5px;
        --header-popover-heading-font: var(--mx-display);
        --header-popover-heading-size: 18px;
        --header-popover-heading-weight: 400;
        --header-popover-button-padding: 5px 12px 6px;
        --header-popover-button-surface: var(--mx-panel-inset);
        --header-popover-button-weight: 700;
        --header-popover-solid: var(--fill);
        --header-popover-solid-text: var(--ink);
        container-type: inline-size;
        padding: 4px 0 var(--foot);
        color: var(--mx-ink);
        background:
            linear-gradient(var(--mx-brick-foot), var(--mx-brick-foot)) bottom / 100%
                calc(var(--foot) * 0.45) no-repeat,
            repeating-linear-gradient(90deg, var(--mx-brick-joint) 0 1.5px, transparent 1.5px 16px)
                bottom / 100% var(--foot) no-repeat,
            var(--mx-brick);
        box-shadow: 0 0 16px 4px var(--mx-shallows);
    }

    .band.wide {
        --foot: 15px;
        padding: 8px 0 var(--foot) 8px;
        border-radius: 5px 0 0 5px;
    }

    .ground {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        align-items: center;
        column-gap: 6px;
        min-height: 64px;
        padding: 2px 10px 2px 4px;
        border-top: 2px solid var(--mx-plaster-light);
        border-bottom: 2px solid var(--mx-plaster-dark);
        background: var(--mx-plaster) var(--mx-plaster-image) 0 0 / 320px;
    }

    .wide .ground {
        --height: clamp(112px, 18dvh, 164px);
        --figure-width: calc(var(--height) * 0.8);
        display: flex;
        gap: 18px;
        min-height: var(--height);
        padding: 4px 20px 4px 10px;
        border-left: 3px solid var(--mx-plaster-light);
    }

    /* The figure stands on the causeway, its feathers up past the far bank. */
    .figure {
        --height: 66px;
        position: relative;
        align-self: stretch;
        width: 60px;
    }

    .figure :global(svg) {
        position: absolute;
        bottom: calc(var(--height) * -0.05);
        left: 50%;
        width: calc(var(--height) * 1.36);
        height: calc(var(--height) * 1.36);
        translate: -50%;
    }

    .wide .figure {
        --height: inherit;
        flex-shrink: 0;
        width: var(--figure-width);
    }

    .words {
        display: flex;
        flex-direction: column;
        justify-content: center;
        min-width: 0;
    }

    .wide .words {
        --title-size: clamp(26px, 4.4dvh, 38px);
        --prompt-size: clamp(17px, 2.5dvh, 22px);
        /* No larger than leaves a row of six clear of the tools at their smallest. */
        --mask-size: min(
            clamp(24px, 4dvh, 36px),
            calc((100cqw - var(--figure-width) - 550px) / 6.6)
        );
        flex: 1;
        gap: 3px;
    }

    .points {
        margin-top: 1px;
    }

    .ends {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        min-width: 0;
    }

    /* As wide as Undo and Replay, so nothing beside them moves as they come and go. */
    .wide .ends {
        flex-shrink: 0;
        gap: 10px;
        min-width: 122px;
    }

    @container (width >= 1000px) {
        .wide .ends {
            min-width: 168px;
        }
    }

    .end {
        min-width: 103px;
        padding: 5px 11px 6px;
        border-radius: 5px;
        font-family: var(--mx-display);
        font-size: 16.5px;
        line-height: 1.3;
        white-space: nowrap;
        color: var(--ink);
        background: var(--fill);
        box-shadow: 0 3px 0 color-mix(in srgb, var(--fill), black 32%);
    }

    .wide .end {
        padding: 11px 17px 13px;
        font-size: 21px;
        box-shadow: 0 4px 0 color-mix(in srgb, var(--fill), black 32%);
    }

    .end:disabled {
        opacity: 0.45;
    }

    .end:not(:disabled):active {
        translate: 0 2px;
    }

    @media (hover: hover) {
        .end:not(:disabled):hover {
            background: color-mix(in srgb, var(--fill), white 14%);
        }
    }

    /* The scores take the row under the winner on a phone, and the tools' place where it is wide. On a
       phone the row above has room for the two lines a look back can tell there. */
    .scored:not(.wide) .ground {
        grid-template-rows: minmax(61px, auto) auto;
    }

    .scored:not(.wide) .scores {
        grid-column: 1 / -1;
        grid-row: 2;
        display: grid;
        justify-content: center;
    }

    /* The narrowest phones. */
    @container (width < 350px) {
        .figure {
            width: 52px;
        }

        .end {
            min-width: 92px;
            padding-inline: 8px;
            font-size: 15px;
        }
    }
</style>
