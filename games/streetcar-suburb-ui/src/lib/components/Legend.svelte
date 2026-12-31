<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { Popover } from 'flowbite-svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { reference }: { reference: string } = $props()

    const session = getGameSession()
    const uid = $props.id()
    const chipId = `legend-${uid}`
    const OFFSET = 6

    const penalty = $derived(session.gameState.penaltyPoints)

    // The popover mounts its contents only while open, so this runs each time it opens.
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
            <h3>Goal</h3>
            <p>
                Run your line, the red streetcar's or the purple bike path, to the buildings whose
                colors match the houses you take. Each house you take scores a point for every cube
                of its color your lines reach.
            </p>
        </section>
        <section>
            <h3>Your turn</h3>
            <p>
                Lay two lines along streets that meet at a corner, anywhere on the board; they need
                not join your earlier lines. Lay just one if nothing can follow it. Lines of the two
                colors may never touch, not even at a corner, so the streets closed to you turn dark
                green. You must also take a house, before or after your lines. The first player only
                lays lines on the opening turn.
            </p>
        </section>
        <section>
            <h3>Buildings</h3>
            <p>
                A house beside a building is settled and may not be taken. In the town a sign marks
                a house you may take, and a settled one is built; among discs a settled house has no
                house mark. Whenever an empty lot has exactly three houses around it, a building
                goes up: three of a color give three cubes of it, two of a color two cubes of it,
                three colors one cube of the color missing. To see what taking a house would build,
                point at it. On a touch screen, tap it once to see and again to take it.
            </p>
        </section>
        <section>
            <h3>Scoring</h3>
            <p>
                The game ends after the turn that leaves no house to take. A building counts for you
                if any of its corners is on your line. Each color scores the houses of it you took
                times its cubes in the buildings that count for you: two yellow houses and three
                yellow cubes score six. Every separate line you have costs {penalty} points. The most
                points wins; on a tie, the most points in one color.
            </p>
        </section>
    </div>
</Popover>

<style>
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
        border-radius: 4px;
        background: var(--sc-panel);
        box-shadow: var(--sc-panel-shadow);
        color: var(--sc-ink);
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
        color: var(--sc-accent);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }
</style>
