<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { Popover } from 'flowbite-svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { Color } from '@tabletop/common'
    import { PieceKind, komiFromConfig, pieceIdsOf, sizeFromConfig } from '@tabletop/tak'

    // A (?) chip that opens a short rules reference.
    let { reference }: { reference: string } = $props()

    const session = getGameSession()
    const uid = $props.id()
    const chipId = `legend-${uid}`
    const OFFSET = 6

    const size = $derived(sizeFromConfig(session.game.config))
    const komi = $derived(komiFromConfig(session.game.config))
    const capstones = $derived(pieceIdsOf(size, Color.White, PieceKind.Capstone).length)

    // Holds the panel to the screen below the header, so it never runs off a short phone. The
    // popover mounts its contents only while open, so this runs each time it opens.
    const fitBelowHeader: Attachment<HTMLElement> = (node) => {
        const fit = () => {
            // Measured from the header it opens under: the panel itself is placed a frame later.
            const below = document.querySelector(reference)?.getBoundingClientRect().bottom ?? 0
            // The visible area: a page wider than the phone stretches innerHeight past it.
            const view = window.visualViewport
            const bottom = view ? view.offsetTop + view.height : window.innerHeight
            const room = bottom - below - OFFSET - 8
            node.style.maxHeight = `${Math.max(160, Math.min(640, room))}px`
        }
        const frame = requestAnimationFrame(fit)
        const view = window.visualViewport ?? window
        view.addEventListener('resize', fit)
        return () => {
            cancelAnimationFrame(frame)
            view.removeEventListener('resize', fit)
        }
    }
</script>

<button type="button" id={chipId} class="chip" aria-label="Rules reference">?</button>
<Popover
    {reference}
    triggeredBy={`#${chipId}`}
    trigger="click"
    placement="bottom-end"
    offset={OFFSET}
    triggerDelay={0}
    transitionParams={{ duration: 60 }}
    arrow={false}
    class="z-50 border-0 bg-transparent shadow-none dark:border-0 dark:bg-transparent"
    classes={{ content: 'p-0' }}
>
    <div class="legend" {@attach fitBelowHeader}>
        <section>
            <h3>Placing</h3>
            <ul>
                <li>Each turn, place one piece or move one stack.</li>
                <li>
                    Place a flat stone, a wall (a stone stood on edge) or {capstones === 1
                        ? 'your capstone'
                        : 'one of your capstones'} on any empty space.
                </li>
                <li>On your first turn only, place one of your opponent’s stones, flat.</li>
            </ul>
        </section>
        <section>
            <h3>Moving</h3>
            <ul>
                <li>
                    Lift up to {size} pieces off a stack with your piece on top and carry them along a
                    row or column, dropping at least one from the bottom on each space in turn.
                </li>
                <li>
                    Nothing lands on or moves over a wall or a capstone, but a capstone dropped
                    alone on a wall flattens it.
                </li>
                <li>
                    Tap a stack to lift it, and again to carry one fewer. Tap a marked space to drop
                    one piece on each space up to it; tap it again to drop another.
                </li>
            </ul>
        </section>
        <section>
            <h3>Winning</h3>
            <ul>
                <li>
                    A road wins: your flat stones and capstones joined side to side between opposite
                    edges. Walls don’t count. If one move makes roads for both players, the player
                    who moved wins.
                </li>
                <li>
                    When the board fills or a player places their last piece, the player with more
                    flats (flat stones on top) wins{komi > 0
                        ? `, Black adding ${komi} (komi) for moving second`
                        : ''}.{Number.isInteger(komi) ? ' Equal flats are a draw.' : ''}
                </li>
                {#if session.takWarning}
                    <li>“Tak!” warns that the player who just moved can make a road next turn.</li>
                {/if}
            </ul>
        </section>
    </div>
</Popover>

<style>
    /* Drawn in the header's own ink, like the turn and Undo beside it. */
    .chip {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        border-radius: 9999px;
        box-shadow: inset 0 0 0 1.5px currentColor;
        color: inherit;
        font-size: 15px;
        font-weight: 700;
        line-height: 1;
        letter-spacing: 0;
    }

    @media (hover: hover) {
        .chip:hover {
            background: color-mix(in srgb, currentColor 12%, transparent);
        }
    }

    .legend {
        width: min(480px, calc(100vw - 16px));
        max-height: min(70dvh, 640px);
        overflow-y: auto;
        padding: 12px 14px;
        border: 1px solid var(--tak-panel-edge);
        border-radius: 0.5rem;
        background: var(--tak-panel);
        box-shadow: var(--tak-panel-shadow);
        color: var(--tak-ink);
        font-size: 14px;
        line-height: 1.35;
        letter-spacing: normal;
        text-align: left;
    }

    @media (max-width: 359px) {
        .legend {
            padding: 10px 12px;
            font-size: 13px;
        }
    }

    section + section {
        margin-top: 10px;
    }

    h3 {
        margin-bottom: 4px;
        color: var(--tak-ink-quiet);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }

    ul {
        padding-left: 1.1em;
        list-style: disc;
    }

    li + li {
        margin-top: 2px;
    }
</style>
