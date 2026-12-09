<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { Popover } from 'flowbite-svelte'
    import { swapRuleFromConfig } from '@tabletop/game-of-y'
    import CoordinateGuide from './CoordinateGuide.svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // A (?) chip that opens a short rules reference; on Kadon's board it also offers the guide to
    // how the points are named.
    let { reference }: { reference: string } = $props()

    const session = getGameSession()
    const uid = $props.id()
    const chipId = `legend-${uid}`
    const OFFSET = 6

    const swapRule = $derived(swapRuleFromConfig(session.game.config))
    const place = $derived(session.placeWord)

    let showGuide = $state(false)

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
    <div class="legend" class:wide={showGuide} {@attach fitBelowHeader}>
        <section>
            <h3>Goal</h3>
            <p>
                Join all three sides of the board with one unbroken chain of your stones. A corner
                {place} belongs to both its sides. Y has no draws.
            </p>
        </section>
        <section>
            <h3>Your turn</h3>
            <p>Place one stone on any empty {place}. Stones never move. Black places first.</p>
        </section>
        {#if swapRule}
            <section>
                <h3>Pie rule</h3>
                <p>
                    On White’s first turn, White may swap instead of placing. The stone stays black,
                    the swapping player becomes Black, and the other player, now White, places next.
                </p>
            </section>
        {/if}
        {#if !session.isHexBoard}
            <section>
                <h3>Kadon’s board</h3>
                <p>
                    93 points, 9 to a side. Most touch six others; three in the middle touch five.
                </p>
                <button
                    type="button"
                    class="guide-button"
                    aria-expanded={showGuide}
                    onclick={() => (showGuide = !showGuide)}
                    >{showGuide ? 'Hide point names' : 'How the points are named'}</button
                >
                {#if showGuide}
                    <CoordinateGuide />
                {/if}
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
        border: 1px solid var(--y-panel-edge);
        border-radius: 0.5rem;
        background: var(--y-panel);
        box-shadow: var(--y-panel-shadow);
        color: var(--y-ink);
        font-size: 14px;
        line-height: 1.35;
        letter-spacing: normal;
        text-align: left;
    }

    /* Room for the guide's point names to stay legible. */
    .legend.wide {
        width: min(560px, calc(100vw - 16px));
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
        color: var(--y-ink-quiet);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }

    .guide-button {
        margin-top: 8px;
        padding: 4px 10px;
        border-radius: 0.375rem;
        background: var(--y-panel-inset);
        box-shadow: inset 0 0 0 1px var(--y-panel-rule);
        color: var(--y-ink);
        font-size: 13px;
        font-weight: 600;
    }

    @media (hover: hover) {
        .guide-button:hover {
            background: var(--y-panel-hover);
        }
    }
</style>
