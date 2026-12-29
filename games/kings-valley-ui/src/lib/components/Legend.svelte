<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import { Layout, Lineup, Setup, setupFromConfig } from '@tabletop/kings-valley'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // A chip on the table beside the view menu. Under the board its reference opens upward; beside
    // it, at the top of the panel, downward. Open until a tap elsewhere, Escape, a scroll or a
    // resize.
    let { drop = 'up' }: { drop?: 'up' | 'down' } = $props()

    const session = getGameSession()
    const GAP = 6

    const layout = $derived(session.gameState.board.layout)
    const retrieve = $derived(setupFromConfig(session.game.config) === Setup.RetrieveTheKing)

    let open = $state(false)
    let chip: HTMLButtonElement

    // In the top layer, as the view menu's list, so neither the board nor a scrolling panel draws
    // over it or clips it; as tall as the room on its side of the chip allows.
    const pop: Attachment<HTMLElement> = (node) => {
        const at = chip.getBoundingClientRect()
        const page = document.documentElement
        // The visible area: a page wider than the phone stretches innerHeight past it.
        const view = window.visualViewport
        const bottom = view ? view.offsetTop + view.height : window.innerHeight
        const top = view ? view.offsetTop : 0
        // As wide as the screen allows, and kept on it however near its edge the chip stands.
        const screen = view ? view.width : page.clientWidth
        const width = Math.min(480, screen - 16)
        node.style.width = `${width}px`
        node.style.right = `${Math.min(Math.max(8, page.clientWidth - at.right), page.clientWidth - width - 8)}px`
        const room = drop === 'down' ? bottom - at.bottom - GAP - 8 : at.top - top - GAP - 8
        if (drop === 'down') node.style.top = `${at.bottom + GAP}px`
        else node.style.bottom = `${page.clientHeight - at.top + GAP}px`
        node.style.maxHeight = `${Math.max(160, Math.min(640, room))}px`
        node.showPopover()
        const close = () => (open = false)
        // Reading on down a reference too tall for the screen scrolls the panel itself.
        const scrolled = (event: Event) => {
            if (!(event.target instanceof Node) || !node.contains(event.target)) close()
        }
        window.addEventListener('resize', close)
        window.addEventListener('scroll', scrolled, true)
        return () => {
            window.removeEventListener('resize', close)
            window.removeEventListener('scroll', scrolled, true)
        }
    }
    const closeOnTapOff: Attachment<HTMLElement> = (node) => {
        const away = (event: PointerEvent) => {
            if (!(event.target instanceof Node) || !node.contains(event.target)) open = false
        }
        const escape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') open = false
        }
        window.addEventListener('pointerdown', away, true)
        window.addEventListener('keydown', escape)
        return () => {
            window.removeEventListener('pointerdown', away, true)
            window.removeEventListener('keydown', escape)
        }
    }
</script>

<div class="rules" {@attach closeOnTapOff}>
    <button
        type="button"
        class="chip"
        bind:this={chip}
        aria-label="Rules reference"
        aria-expanded={open}
        onclick={() => (open = !open)}>?</button
    >
    {#if open}
        <div class="legend" popover="manual" {@attach pop}>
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
                    Slide one of your pieces, king or soldier, in a straight line{layout ===
                    Layout.Hex
                        ? ', six ways across the hexagons'
                        : ', along a row, a file or a diagonal'}. It must go as far as it can,
                    stopping only on the last open cell before the edge, another piece{layout ===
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
                        Each king starts in its wide corner, the Stag's on A1 and the Dragon's on
                        E5, two soldiers flanking it along each edge.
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
                        Each player has three. Instead of sliding a piece, spend one to push a
                        pillar a step along a row or file onto an open cell, never into the valley,
                        and not straight back where the last move pushed it from.
                    </p>
                </section>
            {/if}
            <section>
                <h3>Trapped</h3>
                <p>
                    Shut in your opponent's king and you win. Box in your own and you lose only if
                    it is still shut in when your next turn begins.
                </p>
            </section>
        </div>
    {/if}
</div>

<style>
    .rules {
        position: relative;
        display: flex;
        pointer-events: auto;
    }

    /* As the view menu's button beside it. */
    .chip {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 30px;
        border-radius: 999px;
        background: var(--kv-stone);
        box-shadow:
            inset 0 0 0 1px #0b0a09,
            inset 0 0 0 2px var(--kv-inlay),
            var(--kv-stone-lift);
        color: var(--kv-ink-quiet);
        font-family: var(--kv-serif);
        font-size: 17px;
        font-weight: 700;
        line-height: 1;
    }

    .chip[aria-expanded='true'] {
        color: var(--kv-accent);
    }

    .legend {
        position: fixed;
        inset: auto;
        margin: 0;
        border: 0;
        box-sizing: border-box;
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
