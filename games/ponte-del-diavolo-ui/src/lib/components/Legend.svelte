<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { Popover } from 'flowbite-svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { pieRuleFromConfig } from '@tabletop/ponte-del-diavolo'

    // A (?) chip that opens a short rules reference.
    let { reference }: { reference: string } = $props()

    const session = getGameSession()
    const uid = $props.id()
    const chipId = `legend-${uid}`
    const OFFSET = 6

    const pieRule = $derived(pieRuleFromConfig(session.game.config))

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
    arrow={false}
    class="z-50 border-0 bg-transparent shadow-none dark:border-0 dark:bg-transparent"
    classes={{ content: 'p-0' }}
>
    <div class="legend" {@attach fitBelowHeader}>
        <section>
            <h3>Your turn</h3>
            <p>
                Place two tiles of your colour on open water, or build one bridge between two of
                your tiles. Water is closed where a tile would break the island rules below or lie
                under a bridge.
            </p>
        </section>
        <section>
            <h3>Islands</h3>
            <p>
                Exactly four tiles of one colour joined side to side make an island, in any shape.
                One to three tiles are a sandbank. No group may grow past four. An island may not
                touch another group of its colour, even at a corner; sandbanks may meet at corners.
                Colours touch freely.
            </p>
        </section>
        <section>
            <h3>Bridges</h3>
            <p>
                A bridge joins two of your tiles with one square of empty water between: straight,
                diagonal or a knight's move apart. Each tile carries one bridge at most, bridges
                never cross, and no tile may go under one.
            </p>
        </section>
        <section>
            <h3>Scoring</h3>
            <p>
                Each set of islands joined by your bridges scores 1, 3, 6, 10, 15, … for 1, 2, 3, 4,
                5, … islands. A sandbank can link islands through its bridges but scores nothing.
                Ties go to more islands, then more bridges.
            </p>
        </section>
        <section>
            <h3>The end</h3>
            <p>
                Once you cannot place two tiles you may build a bridge or pass. When white passes,
                red has one last turn; when red passes, the game ends.
            </p>
        </section>
        {#if pieRule}
            <section>
                <h3>Pie rule</h3>
                <p>
                    The first player places two white tiles. The other player then places two red
                    tiles, or swaps to take white, and red plays next.
                </p>
            </section>
        {/if}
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
        border: 1px solid var(--ponte-panel-edge);
        border-radius: 0.5rem;
        background: var(--ponte-panel);
        box-shadow: var(--ponte-panel-shadow);
        color: var(--ponte-ink);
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
        color: var(--ponte-ink-quiet);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }
</style>
