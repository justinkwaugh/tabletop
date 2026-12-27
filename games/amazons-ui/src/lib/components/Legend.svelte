<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { Popover } from 'flowbite-svelte'
    import { endWhenSealedFromConfig, Opening, openingFromConfig } from '@tabletop/amazons'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // A (?) chip that opens a short rules reference.
    let { reference }: { reference: string } = $props()

    const session = getGameSession()
    const uid = $props.id()
    const chipId = `legend-${uid}`
    const OFFSET = 6

    const opening = $derived(openingFromConfig(session.game.config))
    const endWhenSealed = $derived(endWhenSealedFromConfig(session.game.config))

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
    <div class="legend amazons-stone" {@attach fitBelowHeader}>
        <section>
            <h3>Goal</h3>
            <p>
                Be the last player able to move. When it is your turn and none of your amazons can
                move, you lose. There are no draws.
            </p>
        </section>
        <section>
            <h3>Your turn</h3>
            <p>
                Move one of your amazons like a chess queen: any distance in a straight line, along
                a row, a column or a diagonal, never over or onto an amazon or an arrow. Then she
                shoots an arrow from where she landed, also like a queen. The arrow blocks its
                square for the rest of the game. She may shoot back across the square she left.
                White moves first.
            </p>
        </section>
        {#if opening === Opening.PieRule}
            <section>
                <h3>Pie rule</h3>
                <p>
                    After White's first turn, Black may swap instead of moving: the players trade
                    colours, and the player now playing Black moves next.
                </p>
            </section>
        {:else if opening === Opening.NoFirstShot}
            <section>
                <h3>No first shot</h3>
                <p>White's first turn is a move without an arrow.</p>
            </section>
        {/if}
        <section>
            <h3>Territory</h3>
            <p>
                Squares joined by a king's step, arrows aside, make up a region. A region holding
                only one side's amazons is sealed: its empty squares are that side's to use. The
                player cards count each side's sealed squares, the board tints them, and the badge
                by each amazon counts the empty squares her region still holds.
                {#if endWhenSealed}
                    This game ends once no region holds both sides: the side to move wins only with
                    more squares, as it runs out first on a tie.
                {:else}
                    Once every region is sealed, the side with more room usually wins; play goes on
                    until a player cannot move.
                {/if}
            </p>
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
        font-family: var(--amazons-inscription);
        font-size: 15px;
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
        padding: 12px 16px 14px;
        border-radius: 4px;
        font-family: Georgia, 'Times New Roman', serif;
        font-size: 14.5px;
        line-height: 1.4;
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

    /* Headings carved like the turn row, over a hairline of the stone's shade. */
    h3 {
        margin-bottom: 4px;
        padding-bottom: 2px;
        border-bottom: 1px solid rgb(60 45 20 / 0.25);
        color: var(--amazons-ink);
        font-family: var(--amazons-inscription);
        font-size: 14px;
        letter-spacing: 0.14em;
        text-transform: uppercase;
    }
</style>
