<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { Popover } from 'flowbite-svelte'
    import { Layout, Lineup, Setup, setupFromConfig } from '@tabletop/kings-valley'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { reference }: { reference: string } = $props()

    const session = getGameSession()
    const uid = $props.id()
    const chipId = `legend-${uid}`
    const OFFSET = 6

    const layout = $derived(session.gameState.board.layout)
    const retrieve = $derived(setupFromConfig(session.game.config) === Setup.RetrieveTheKing)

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
                Bring your king to rest in the valley, the crowned cell at the centre. A player
                whose king cannot move when their turn begins loses.
            </p>
        </section>
        <section>
            <h3>Your turn</h3>
            <p>
                Slide one of your pieces, king or soldier, in a straight line{layout === Layout.Hex
                    ? ', six ways across the hexagons'
                    : ', along a row, a file or a diagonal'}. It must go as far as it can, stopping
                only on the last open cell before the edge, another piece{layout ===
                    Layout.Classic || layout === Layout.Hex
                    ? ''
                    : ' or a pillar'}. Only a king may stop in the valley; a soldier may slide
                across it. The Stag moves first, and must open with a soldier.
            </p>
        </section>
        {#if session.lineup === Lineup.Corners}
            <section>
                <h3>Corners</h3>
                <p>
                    Each king starts in its wide corner, the Stag's on A1 and the Dragon's on E5,
                    two soldiers flanking it along each edge.
                </p>
            </section>
        {/if}
        {#if retrieve}
            <section>
                <h3>Retrieve the King</h3>
                <p>The kings start swapped, each where the other side's king would.</p>
            </section>
        {/if}
        {#if layout === Layout.MoonLabyrinth}
            <section>
                <h3>Moon tokens</h3>
                <p>
                    Each player has three. Instead of sliding a piece, spend one to push a pillar a
                    step along a row or file onto an open cell, never into the valley, and not
                    straight back where the last move pushed it from.
                </p>
            </section>
        {/if}
        <section>
            <h3>Trapped</h3>
            <p>
                Shut in your opponent's king and you win. Box in your own and you lose only if it is
                still shut in when your next turn begins.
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
        background: var(--kv-stone);
        box-shadow: var(--kv-panel-shadow);
        color: var(--kv-ink);
        font-family: var(--kv-serif);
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
        color: var(--kv-accent);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
    }
</style>
