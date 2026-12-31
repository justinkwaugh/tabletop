<script lang="ts">
    import { cardRules } from '../board/cardRules.js'
    import { getTableSession } from '../model/tableContext.svelte.js'
    import CardCloseUp from './CardCloseUp.svelte'
    import { CloseLook } from './closeLook.svelte.js'
    import HandCard from './HandCard.svelte'
    import { noTextSelection } from './handDrag.js'
    import RunRail from './RunRail.svelte'

    // The cards of one space laid out to look through, the top one first, over the table beside the
    // mark that opened them; a tap anywhere else puts them away.
    const session = getTableSession()
    const opened = $derived(session.lookedThrough)
    const cards = $derived(
        opened ? session.stackAt(session.gameState, opened.space).toReversed() : []
    )
    let width = $state(0)
    let height = $state(0)
    const MARGIN = 8
    // Above the mark, or below it near the top of the screen, and wholly on the screen.
    const place = $derived.by(() => {
        if (!opened) return { left: 0, top: 0 }
        const { from } = opened
        const left = from.left + from.width / 2 - width / 2
        const above = from.top - height - MARGIN
        return {
            left: Math.max(MARGIN, Math.min(window.innerWidth - width - MARGIN, left)),
            top: Math.max(
                MARGIN,
                above >= MARGIN
                    ? above
                    : Math.min(window.innerHeight - height - MARGIN, from.bottom + MARGIN)
            )
        }
    })
    let panel: HTMLElement | undefined = $state()
    function tapAway(event: PointerEvent) {
        const target = event.target
        if (!opened || !(target instanceof Element)) return
        if (panel?.contains(target) || target.closest('.stack-mark, .close-look')) return
        session.closeStack()
    }
    const closeLook = new CloseLook(() => false)
</script>

<svelte:window
    onpointerdowncapture={tapAway}
    onkeydown={(event) => {
        if (event.key === 'Escape') session.closeStack()
    }}
/>

<!-- A small pile of cards, the one at this end of it picked out. -->
{#snippet pile(end: 'top' | 'bottom')}
    <svg class="pile" viewBox="0 0 20 16" aria-hidden="true">
        {#each [10.5, 7.5, 4.5] as y, index (y)}
            <path
                class:picked={index === (end === 'top' ? 2 : 0)}
                d="M10 {y - 4}L19 {y}L10 {y + 4}L1 {y}Z"
            ></path>
        {/each}
    </svg>
{/snippet}

{#if opened && cards.length > 0}
    <div
        class="stack-view"
        role="dialog"
        aria-label="Cards on this space, the top one first"
        bind:this={panel}
        bind:offsetWidth={width}
        bind:offsetHeight={height}
        style:left="{place.left}px"
        style:top="{place.top}px"
        style:visibility={width > 0 ? undefined : 'hidden'}
        {...closeLook.handlers}
        {@attach closeLook.panel}
        {@attach noTextSelection}
    >
        {#if cards.length > 1}
            <!-- Which way the pile runs, whatever room there is and however far it is scrolled. -->
            <RunRail>
                {#snippet start()}{@render pile('top')}<span>Top</span>{/snippet}
                {#snippet end()}<span>Bottom</span>{@render pile('bottom')}{/snippet}
            </RunRail>
        {:else}
            <div class="title">Your face-down card</div>
        {/if}
        <div class="cards" onscroll={closeLook.close}>
            {#each cards as { cardId, face } (cardId)}
                <div class="card">
                    <!-- One face down to the viewer has nothing to read. -->
                    <div data-card={face ?? (cardRules.faceDown(cardId) ? undefined : cardId)}>
                        <HandCard
                            cardId={face ?? cardId}
                            plain={session.plainFaces}
                            pipNames={session.pipNames}
                            indices={session.cornerNumbers}
                            place="board"
                            liftable={false}
                        />
                    </div>
                    {#if face !== undefined}
                        <span class="note">Face down: only you see it</span>
                    {:else if cardRules.faceDown(cardId)}
                        <span class="note">Face down</span>
                    {/if}
                </div>
            {/each}
        </div>
    </div>
{/if}

{#if closeLook.shown}
    <CardCloseUp at={closeLook.shown} place="board" onclose={closeLook.close} />
{/if}

<style>
    .stack-view {
        --ct-card-width: 92px;
        position: fixed;
        z-index: 55;
        max-width: calc(100vw - 16px);
        box-sizing: border-box;
        padding: 9px 12px 10px;
        border-radius: 10px;
        background: var(--ct-panel);
        box-shadow:
            inset 0 0 0 1px var(--ct-panel-edge),
            0 8px 22px rgb(0 0 0 / 0.5);
        color: var(--ct-ink);
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
    }

    .title {
        font-size: 12px;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: var(--ct-ink-quiet);
    }

    .cards {
        display: flex;
        justify-content: safe center;
        gap: 10px;
        overflow-x: auto;
        padding: 9px 2px 0;
    }

    .card {
        flex: none;
        width: var(--ct-card-width);
        display: flex;
        flex-direction: column;
        gap: 5px;
    }

    /* One a press draws large to read. */
    [data-card] :global(.hit) {
        cursor: zoom-in;
    }

    .pile {
        flex: none;
        width: 20px;
        height: 16px;
    }

    .pile path {
        fill: var(--ct-panel);
        stroke: var(--ct-ink-quiet);
        stroke-width: 1;
        stroke-linejoin: round;
    }

    .pile .picked {
        fill: var(--ct-gold);
        stroke: var(--ct-gold);
    }

    .note {
        font-size: 11px;
        line-height: 1.2;
        text-align: center;
        color: var(--ct-ink-quiet);
    }
</style>
