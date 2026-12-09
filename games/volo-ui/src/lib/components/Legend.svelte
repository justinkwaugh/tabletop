<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { Popover } from 'flowbite-svelte'

    // A (?) chip that opens a short rules reference.
    let { reference }: { reference: string } = $props()

    const uid = $props.id()
    const chipId = `legend-${uid}`
    const OFFSET = 6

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
            <h3>Flying</h3>
            <ul>
                <li>
                    Fly one bird, or a straight line of your birds, in any of the six directions
                    over empty points. Birds of either colour and the centre hole block the way.
                </li>
                <li>
                    It must stop next to another of your flocks, joining it. A flock may never be
                    split, but part of one may fly as long as it stays joined.
                </li>
            </ul>
        </section>
        <section>
            <h3>Adding a bird</h3>
            <ul>
                <li>
                    Add a bird on any empty point not next to one of your own birds, and not in a
                    region your opponent has walled off from all your birds.
                </li>
            </ul>
        </section>
        <section>
            <h3>Regions</h3>
            <ul>
                <li>
                    When a move walls your opponent's birds into two or more regions, you keep one
                    region; their birds in the others fly away, back to their supply.
                </li>
            </ul>
        </section>
        <section>
            <h3>Winning</h3>
            <ul>
                <li>Gather all your birds in the sky into one flock.</li>
                <li>
                    With no flight and only your own regions to add birds to, you may pass. Two
                    passes in a row draw the game.
                </li>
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
        border: 1px solid var(--volo-panel-edge);
        border-radius: 0.5rem;
        background: var(--volo-panel);
        box-shadow: var(--volo-panel-shadow);
        color: var(--volo-ink);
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
        color: var(--volo-ink-quiet);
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
