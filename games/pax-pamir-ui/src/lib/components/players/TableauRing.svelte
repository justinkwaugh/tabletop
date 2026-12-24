<script lang="ts">
    import { untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import { prefersReducedMotion } from 'svelte/motion'
    import { chainSidewaysScroll } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Cube from '../pieces/Cube.svelte'
    import WazirTile from '../cards/WazirTile.svelte'
    import { roomText } from '$lib/utils/room.js'
    import Capabilities from './Capabilities.svelte'
    import Tableau from './Tableau.svelte'
    import WovenBand from './WovenBand.svelte'

    const session = getGameSession()

    // Every tableau in one line, in the order spies travel them: the player's own first, its
    // actions ready to use, then the others clockwise. The right end of the last joins the left
    // end of the first.

    // Room kept beside a card scrolled to, for the button that goes on to the next, and how much of a
    // card may be cut off while it still counts as in view.
    const MARGIN = 96
    const SLACK = 20

    const startAtMine: Attachment<HTMLElement> = (ring) => {
        if (session.myPlayerId) ring.scrollLeft = 0
    }

    let strip: HTMLElement | undefined = $state()
    // The cards to choose that lie out of view past either end of the strip.
    let past: { left: number; right: number } = $state.raw({ left: 0, right: 0 })

    // For each card there is to choose, in order along the strip: how much of it is cut off, and how
    // far the strip would scroll to show it. Both are negative to the left.
    function choices(ring: HTMLElement): { cut: number; distance: number }[] {
        const { left, right } = ring.getBoundingClientRect()
        // The strip goes no further than its ends, and shows the cards there without the room.
        const back = -ring.scrollLeft
        const on = ring.scrollWidth - ring.clientWidth - ring.scrollLeft
        return [...ring.querySelectorAll('.pressable')].map((tile) => {
            const box = tile.getBoundingClientRect()
            const beyond = (room: number) =>
                Math.min(0, box.left - left - room) + Math.max(0, box.right - right + room)
            return { cut: beyond(0), distance: Math.min(Math.max(beyond(MARGIN), back), on) }
        })
    }

    function measure() {
        if (!strip) return
        const all = choices(strip)
        // A button that has cards past the end to go to also lies over the last one in view.
        const left = all.some(({ cut }) => cut < -SLACK)
            ? all.filter(({ distance }) => distance < -SLACK).length
            : 0
        const right = all.some(({ cut }) => cut > SLACK)
            ? all.filter(({ distance }) => distance > SLACK).length
            : 0
        if (left !== past.left || right !== past.right) past = { left, right }
    }

    function scrollBy(distance: number) {
        strip?.scrollBy({
            left: distance,
            behavior: prefersReducedMotion.current ? 'instant' : 'smooth'
        })
    }

    function showNext(side: 'left' | 'right') {
        if (!strip) return
        const all = choices(strip)
        const next =
            side === 'left'
                ? all.findLast(({ distance }) => distance < -SLACK)
                : all.find(({ distance }) => distance > SLACK)
        if (next) scrollBy(next.distance)
    }

    // Brings a card there is to choose into view, unless one is already.
    const showChoice: Attachment<HTMLElement> = (ring) => {
        const count = session.pressableCards.size
        untrack(measure)
        if (count === 0) return
        const all = choices(ring)
        if (all.length === 0 || all.some(({ cut }) => Math.abs(cut) <= SLACK)) return
        scrollBy(
            all.reduce((a, b) => (Math.abs(b.distance) < Math.abs(a.distance) ? b : a)).distance
        )
    }
</script>

<svelte:window onresize={measure} />

{#if session.declared}
    <section
        class="circuit"
        aria-label="Tableaus, in the order spies travel them"
        data-testid="pp-ring"
    >
        <div
            class="strip"
            bind:this={strip}
            onscroll={measure}
            {@attach startAtMine}
            {@attach showChoice}
            {@attach chainSidewaysScroll}
        >
            {#each session.seatsFromMine as { playerId, name, tones, mine } (playerId)}
                {@const player = session.gameState.getPlayerState(playerId)}
                <div class="rug" class:mine>
                    <WovenBand color={tones.face} height={mine ? 9 : 7} />
                    <h3>
                        <Cube {playerId} size={15} />{mine ? 'Your tableau' : name}
                        <span class="of" class:full={player.tableau.length > player.tableauSize()}
                            >{roomText(player.tableau.length, player.tableauSize())}</span
                        >
                    </h3>
                    <div class="cards">
                        <Capabilities {playerId} {mine} />
                        {#each session.wazirsOf(playerId) as { region } (region)}
                            <WazirTile {region} small={!mine} usable={mine} />
                        {/each}
                        <Tableau
                            {playerId}
                            small={!mine}
                            usable={mine}
                            empty={mine ? 'No cards in play yet.' : 'Nothing in play'}
                        />
                    </div>
                </div>
            {/each}
        </div>
        {#each ['left', 'right'] as const as side (side)}
            {#if past[side] > 0}
                <button
                    type="button"
                    class="more {side}"
                    aria-label="{past[side]} more {past[side] === 1
                        ? 'card'
                        : 'cards'} to choose to the {side}"
                    onclick={() => showNext(side)}
                >
                    {#if side === 'left'}<svg
                            viewBox="0 0 8 12"
                            width="8"
                            height="12"
                            aria-hidden="true"><path d="M7 0 1 6l6 6z"></path></svg
                        >{/if}
                    {past[side]} more
                    {#if side === 'right'}<svg
                            viewBox="0 0 8 12"
                            width="8"
                            height="12"
                            aria-hidden="true"><path d="M1 0l6 6-6 6z"></path></svg
                        >{/if}
                </button>
            {/if}
        {/each}
    </section>
{/if}

<style>
    .circuit {
        position: relative;
        flex-shrink: 0;
    }
    .strip {
        position: relative;
        display: flex;
        gap: 5px;
        padding: 0 12px 10px;
        background: var(--pp-wool);
        overflow-x: auto;
        scrollbar-width: thin;
        scrollbar-color: var(--pp-edge) transparent;
    }
    .rug {
        flex-shrink: 0;
        background: var(--pp-night);
    }
    /* The band is as wide as its cards, and never wider for its own sake. */
    .rug :global(.band) {
        width: 0;
        min-width: 100%;
    }
    .rug :global(.empty) {
        align-self: flex-start;
    }
    h3 {
        position: sticky;
        left: 0;
        display: flex;
        align-items: center;
        gap: 5px;
        width: max-content;
        margin: 0;
        padding: 3px 8px 2px;
        font-size: 14px;
        font-weight: 700;
        white-space: nowrap;
    }
    .mine h3 {
        font-size: 15px;
    }
    .of {
        margin-left: 4px;
        font-weight: 400;
        color: var(--pp-dim);
    }
    .of.full {
        color: var(--pp-camel);
        font-weight: 700;
    }
    .cards {
        display: flex;
        gap: 7px;
        padding: 4px 8px 8px;
    }
    .mine .cards {
        --tile: 140px;
        gap: 9px;
    }
    .more {
        position: absolute;
        top: 50%;
        z-index: 3;
        display: flex;
        align-items: center;
        gap: 6px;
        min-height: 40px;
        padding: 0 11px;
        transform: translateY(-50%);
        background: var(--pp-camel);
        color: var(--pp-ink);
        font-size: 14px;
        font-weight: 700;
        cursor: pointer;
    }
    .more path {
        fill: currentColor;
    }
    .more.left {
        left: 0;
        border-radius: 0 4px 4px 0;
    }
    .more.right {
        right: 0;
        border-radius: 4px 0 0 4px;
    }
</style>
