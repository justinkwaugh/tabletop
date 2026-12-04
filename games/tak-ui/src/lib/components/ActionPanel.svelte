<script lang="ts">
    import { gsap } from 'gsap'
    import { Color } from '@tabletop/common'
    import { PlacedAs, PieceKind, pieceIdsOf, type BoardSize } from '@tabletop/tak'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { historyEntries } from '$lib/history/historyEntries.js'
    import { lookOf } from '$lib/board/looks.js'
    import { dropped } from '$lib/board/movePlan.js'
    import HistoryEntryLine from './HistoryEntryLine.svelte'
    import { holdTallest } from './holdTallest.js'
    import GameEndPanel from './GameEndPanel.svelte'
    import PieceIcon from './PieceIcon.svelte'
    import { TakAnimator } from '$lib/animators/takAnimator.js'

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
    const size = $derived(session.gameState.board.size as BoardSize)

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

    const inHand = $derived(session.plan ? session.plan.carried - dropped(session.plan) : 0)

    const prompt = $derived.by(() => {
        const plan = session.plan
        if (plan) {
            if (plan.drops.length === 0) {
                return `Carrying ${plan.carried}: drop on a marked space`
            }
            return `${inHand} in hand: drop on a marked space`
        }
        if (session.isOpening && session.placingColor) {
            return `Place one of ${COLOR_NAMES[session.placingColor]}’s stones on an empty space`
        }
        if (session.canPlace) return session.canMove ? 'or move a stack' : 'on an empty space'
        return undefined
    })
</script>

<!-- One row: the last move while you wait, the prompt on your turn. -->
<div class="panel" {@attach holdTallest} {@attach tak.attach}>
    {#if ended}
        <GameEndPanel />
    {:else if session.isViewingHistory || prompt === undefined}
        {#if session.takThreat && !session.isViewingHistory}
            <span class="tak" {@attach tak.enter}>Tak!</span>
        {/if}
        {#if lastEntry}
            <HistoryEntryLine entry={lastEntry} brief />
        {:else}
            <span>{session.isViewingHistory ? 'The game begins' : 'Waiting for turn'}</span>
        {/if}
    {:else}
        {#if session.takThreat}<span class="tak" {@attach tak.enter}>Tak!</span>{/if}
        {#if session.canPlace && !session.plan && !session.isOpening}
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
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 4px 8px;
        min-height: 50px;
        padding: 4px 16px;
        text-align: center;
        font-size: 18px;
        letter-spacing: 0.02em;
        color: var(--tak-ink);
    }

    .kinds {
        display: inline-flex;
        gap: 4px;
    }

    .kind {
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

    .kind[aria-checked='true'] {
        box-shadow:
            inset 0 0 0 2px #0a8fb0,
            0 0 0 1px rgb(0 0 0 / 0.35);
        background: #ffffff;
    }

    .tak {
        display: inline-block;
        font-weight: 700;
        letter-spacing: 0.08em;
        color: #9a2a14;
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

        .kind {
            height: 32px;
            min-width: 34px;
        }
    }
</style>
