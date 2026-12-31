<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import BidGrid from './BidGrid.svelte'
    import RankedBids from './RankedBids.svelte'

    // The bids open to the player, in a menu under the action area, after Königrufen's bid menu:
    // open at the start of the turn, stopping above the hand so it stays in view, and scrolling.
    // It is the printed table in Ray Gallardo's layout, read from the lowest bid to the highest: with
    // every bid where there is room; on a phone, the contracts alone, each telling its bids when tapped.
    let { label, openAtOnce = true }: { label: string; openAtOnce?: boolean } = $props()

    const gameSession = getGameSession()
    const id = $props.id()
    // The menu is never shorter than this, even if it then covers the top of the hand.
    const MinHeight = 160
    const Gap = 6
    // The printed table needs this much width; a narrower menu has the contracts alone.
    const WideFrom = 900

    let trigger: HTMLButtonElement | undefined = $state()
    let menu: HTMLElement | undefined = $state()
    let open = $state(false)
    let wide = $state(true)
    // Too short, as on a small phone or one held sideways, for a contract's terms over the table.
    const ShortUnder = 340
    let short = $state(false)

    // Places the menu under the trigger's row, across the action area, down to the hand. The
    // full table keeps its own width; the contracts alone take the action area's.
    function place() {
        if (!trigger || !menu) {
            return
        }
        const button = trigger.getBoundingClientRect()
        const area = (trigger.closest('.action-area') ?? trigger).getBoundingClientRect()
        const top = button.bottom + Gap
        // It stops at my highest card, or before they are dealt, at my row at the foot of the
        // table, plate and hand.
        const hand = gameSession.cardPlaces.myHandElement()
        const cardTops = [...(hand?.querySelectorAll('[data-card]') ?? [])].map(
            (card) => card.getBoundingClientRect().top
        )
        const handTop =
            cardTops.length > 0
                ? Math.min(...cardTops)
                : (hand?.parentElement?.getBoundingClientRect().top ?? innerHeight)
        const bottom =
            handTop > top + MinHeight && handTop < innerHeight ? handTop - Gap : innerHeight - Gap
        const width = area.width - 2 * Gap
        const height = Math.max(bottom - top, MinHeight)
        short = height < ShortUnder
        wide = width >= WideFrom
        Object.assign(menu.style, {
            top: `${top}px`,
            left: `${area.left + Gap}px`,
            width: wide ? '' : `${width}px`,
            maxWidth: `${width}px`,
            maxHeight: `${height}px`
        })
    }

    // Opened as the page loads, the menu may come before the table is scaled to the window: it
    // follows the table into place for its first second.
    const SettleMs = 1000

    function settle() {
        const until = performance.now() + SettleMs
        const step = () => {
            if (open && performance.now() < until) {
                place()
                requestAnimationFrame(step)
            }
        }
        requestAnimationFrame(step)
    }

    // The bids are drawn only while open, so each opening starts with no terms unfolded.
    function onBeforeToggle(event: ToggleEvent) {
        open = event.newState === 'open'
        if (open) {
            place()
            settle()
        }
    }

    function openOnMount(element: HTMLElement) {
        if (openAtOnce) {
            element.showPopover()
        }
    }

    // Keeps the menu under its button when the page or a panel around the game scrolls.
    function followScrolling() {
        const follow = () => open && place()
        addEventListener('scroll', follow, { capture: true, passive: true })
        return () => removeEventListener('scroll', follow, { capture: true })
    }
</script>

<svelte:window onresize={() => open && place()} />

<button
    bind:this={trigger}
    type="button"
    class="choice"
    class:open
    popovertarget={id}
    aria-haspopup="dialog"
    aria-expanded={open}>{label} <span class="caret" aria-hidden="true">▾</span></button
>

<div
    bind:this={menu}
    {id}
    class="menu"
    popover="auto"
    role="dialog"
    aria-label="Bids"
    onbeforetoggle={onBeforeToggle}
    {@attach openOnMount}
    {@attach followScrolling}
>
    <div class="top">
        <span class="title">Bids, lowest first</span>
        <button type="button" class="close" aria-label="Close" onclick={() => menu?.hidePopover()}
            >✕</button
        >
    </div>
    {#if open}
        {#if wide}
            <RankedBids />
        {:else}
            <BidGrid {short} />
        {/if}
    {/if}
</div>

<style>
    .caret {
        font-size: 0.75em;
        opacity: 0.8;
    }

    .open {
        background: rgb(232 195 90 / 0.2);
    }

    .menu {
        position: fixed;
        inset: auto;
        margin: 0;
        padding: 0 8px 6px;
        overflow-y: auto;
        border: 1px solid rgb(232 195 90 / 0.45);
        border-radius: 10px;
        background: rgb(13 30 45);
        color: #f1e7cf;
        box-shadow: 0 6px 0 rgb(0 0 0 / 0.35);
    }

    /* The title stays as the bids scroll under it, 30px tall; the tables' headings stick below
       it. */
    .top {
        position: sticky;
        top: 0;
        z-index: 2;
        display: flex;
        align-items: center;
        justify-content: space-between;
        box-sizing: border-box;
        height: 30px;
        padding: 6px 0 4px;
        background: rgb(13 30 45);
        font-size: 0.85rem;
    }

    .title {
        color: #e8c35a;
        font-weight: 600;
    }

    .close {
        padding: 0 6px;
        font-size: 1rem;
        opacity: 0.8;
    }
</style>
