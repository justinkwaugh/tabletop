<script lang="ts">
    import { gsap } from 'gsap'
    import { Color } from '@tabletop/common'
    import { PlacedAs, PieceKind, pieceIdsOf } from '@tabletop/tak'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { historyEntries } from '$lib/history/historyEntries.js'
    import { lookOf } from '$lib/board/looks.js'
    import { dropped } from '$lib/board/movePlan.js'
    import HistoryEntryLine from './HistoryEntryLine.svelte'
    import { holdTallest } from './holdTallest.js'
    import GameEndPanel from './GameEndPanel.svelte'
    import PieceIcon from './PieceIcon.svelte'
    import { TakAnimator } from '$lib/animators/takAnimator.svelte.js'
    import { TAK_LETTERING } from '$lib/board/takLettering.js'
    import { TAK_PANEL_SHADOW } from '$lib/board/takGlow.js'

    const session = getGameSession()
    // "Tak!" pops up as the move that brings it lands.
    const tak = new TakAnimator<HTMLElement>(session, (node) =>
        gsap.fromTo(
            node,
            { scale: 0.3, opacity: 0 },
            { scale: 1, opacity: 1, duration: 0.35, ease: 'back.out(3)', clearProps: 'all' }
        )
    )

    // The ending takes the panel's place, so the height it holds keeps the board still.
    const ended = $derived(session.gameState.result !== undefined && !session.isViewingHistory)
    const lastEntry = $derived(historyEntries(session.actions).at(-1))
    const size = $derived(session.gameState.board.size)

    const COLOR_NAMES = { [Color.White]: 'White', [Color.Black]: 'Black' }

    const NAMES: Record<PlacedAs, string> = {
        [PlacedAs.Flat]: 'flat stone',
        [PlacedAs.Wall]: 'wall',
        [PlacedAs.Capstone]: 'capstone'
    }

    // A representative piece of the colour being placed, for the kind buttons.
    function iconFor(as: PlacedAs) {
        const color = session.placingColor ?? Color.White
        const kind = as === PlacedAs.Capstone ? PieceKind.Capstone : PieceKind.Stone
        const id = pieceIdsOf(size, color, kind)[0]
        return lookOf(
            size,
            id,
            as === PlacedAs.Capstone ? 'capstone' : as === PlacedAs.Wall ? 'wall' : 'flat',
            {
                flat: false,
                square: session.squarePieces,
                turns: 0
            }
        )
    }

    // "Tak!" stands at the panel's left, in the box's lettering, clear of the prompt beside it. It
    // is drawn as the move bringing it starts, unseen till it lands; the prompt makes room for it
    // with the state the move leads to.
    const threat = $derived(!ended && session.takThreat && !session.isViewingHistory)
    const showTak = $derived(threat || tak.coming !== undefined)

    const inHand = $derived(
        session.movePlan ? session.movePlan.carried - dropped(session.movePlan) : 0
    )

    // A tap on the space the hand is over drops one there: back onto the lifted stack before any
    // drop (carrying one fewer, or putting it back), or another on the space dropped on last. With
    // pieces still in hand, dropping the rest where the hand is always makes a move, so it always
    // may.
    function dropHere() {
        if (session.handAt !== undefined) void session.chooseSpace(session.handAt)
    }

    const prompt = $derived.by(() => {
        if (session.isOpening && session.placingColor) {
            return `Place one of ${COLOR_NAMES[session.placingColor]}’s stones on an empty space`
        }
        if (session.canPlace) return session.canMove ? 'or move a stack' : 'on an empty space'
        return undefined
    })
</script>

<!-- One row: the last move while you wait, the prompt on your turn. -->
<div class="panel" class:threat {@attach holdTallest} {@attach tak.attach}>
    {#if showTak}
        <span class="tak-slot">
            <span class="tak" aria-label="Tak!" role="img" {@attach tak.drawn}>
                <svg viewBox="-55 -61 107 64" height="28" width="47" aria-hidden="true">
                    <!-- Its soft shadow, pre-rendered (scripts/render-lettering.mjs). -->
                    <image
                        href={TAK_PANEL_SHADOW.url}
                        x={TAK_PANEL_SHADOW.x}
                        y={TAK_PANEL_SHADOW.y}
                        width={TAK_PANEL_SHADOW.width}
                        height={TAK_PANEL_SHADOW.height}
                    ></image>
                    <path d={TAK_LETTERING} class="letters"></path>
                </svg>
            </span>
        </span>
    {/if}
    {#if ended}
        <GameEndPanel />
    {:else if session.movePlan}
        <span>Carrying {inHand}:</span>
        <button type="button" class="act" onclick={dropHere}>Drop</button>
        <span>here or move</span>
    {:else if session.isViewingHistory || prompt === undefined}
        {#if lastEntry}
            <HistoryEntryLine entry={lastEntry} brief />
        {:else}
            <span>{session.isViewingHistory ? 'The game begins' : 'Waiting for turn'}</span>
        {/if}
    {:else}
        {#if session.canPlace && !session.movePlan && !session.isOpening}
            <span>Place</span>
            <span class="kinds" role="radiogroup" aria-label="Piece to place">
                {#each session.placeChoices as choice (choice.as)}
                    <button
                        type="button"
                        class="kind"
                        role="radio"
                        aria-checked={session.placing === choice.as}
                        aria-label={NAMES[choice.as]}
                        title="{NAMES[choice.as]} ({choice.left} left)"
                        onclick={() => session.choosePlaceAs(choice.as)}
                    >
                        <PieceIcon look={iconFor(choice.as)} height={26} />
                    </button>
                {/each}
            </span>
        {/if}
        <span>{prompt}</span>
    {/if}
</div>

<style>
    .panel {
        position: relative;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 4px 8px;
        min-height: 50px;
        padding: 4px 16px;
        text-align: center;
        font-family: var(--tak-serif);
        font-size: 18px;
        font-weight: 700;
        color: var(--tak-count-ink);
    }

    /* Room at the left for "Tak!", the prompt centred in the rest. */
    .panel.threat {
        padding-inline-start: 62px;
    }

    .kinds {
        display: inline-flex;
        gap: 4px;
    }

    .kind {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        height: 36px;
        min-width: 40px;
        padding: 2px 4px;
        border-radius: 8px;
        box-shadow: inset 0 0 0 1px var(--tak-panel-edge);
        background: var(--tak-panel-inset);
    }

    /* Chosen, set in a brass rim in relief as the player cards' turn rim is: lit along the top
       and left, shaded along the bottom and right, a dark edge either side. Borders rather than
       stacked shadows, so each edge is smoothed once, and all inside the chip. */
    .kind[aria-checked='true'] {
        background: #ffffff;
    }

    .kind[aria-checked='true']::before,
    .kind[aria-checked='true']::after {
        content: '';
        position: absolute;
        pointer-events: none;
    }

    .kind[aria-checked='true']::before {
        inset: 0;
        border-radius: 8px;
        border: 1px solid var(--tak-brass-shade);
    }

    .kind[aria-checked='true']::after {
        inset: 1px;
        border-radius: 7px;
        border: 2px solid;
        border-color: var(--tak-brass-lit) var(--tak-brass-dim) var(--tak-brass-dim)
            var(--tak-brass-lit);
        box-shadow: inset 0 0 0 1px var(--tak-brass-shade);
    }

    /* Does what a tap on the space the hand is over does. */
    .act {
        padding: 3px 12px;
        border-radius: 9999px;
        box-shadow: inset 0 0 0 1.5px currentColor;
        font-size: 0.9em;
        font-weight: 600;
        line-height: 1.3;
    }

    @media (hover: hover) {
        .act:hover {
            background: color-mix(in srgb, currentColor 10%, transparent);
        }
    }

    .tak-slot {
        position: absolute;
        inset-block: 0;
        inset-inline-start: 10px;
        display: flex;
        align-items: center;
    }

    .tak {
        display: inline-flex;
    }

    /* The box's lettering, as the board's callout draws it. */
    .tak svg {
        overflow: visible;
    }

    .tak .letters {
        fill: var(--tak-lettering);
        stroke: var(--tak-oxblood);
        stroke-width: 5;
        stroke-linejoin: round;
        paint-order: stroke;
    }

    @media (hover: hover) {
        .kind:hover {
            background: var(--tak-panel-hover);
        }
    }

    @media (max-width: 639px) {
        .panel {
            font-size: 16px;
            padding: 4px 8px;
        }

        .panel.threat {
            padding-inline: 48px 2px;
            column-gap: 5px;
        }

        .panel.threat .kind {
            min-width: 30px;
        }

        .tak-slot {
            inset-inline-start: 6px;
        }

        .tak svg {
            height: 22px;
            width: 37px;
        }

        .kind {
            height: 32px;
            min-width: 34px;
        }
    }
</style>
