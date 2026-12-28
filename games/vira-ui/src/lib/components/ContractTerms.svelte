<script lang="ts" module>
    // Only one contract's terms show at a time.
    let hideShown: (() => void) | undefined
</script>

<script lang="ts">
    import { tick, type Snippet } from 'svelte'
    import type { Contract } from '@tabletop/vira'
    import { contractTerms, type ContractTerms } from '$lib/utils/contractSummary.js'
    import TermLines from './TermLines.svelte'

    // A contract named in the header, the action area or the bid menu, drawn as the plain text it
    // was. Pointing at it shows its terms below it; a click or tap keeps them open until a click
    // outside or Escape (after Königrufen's). In the bid list a click unfolds them in place instead.
    let {
        contract,
        terms: given,
        unfolded = false,
        onunfold,
        children
    }: {
        contract: Contract
        terms?: ContractTerms
        unfolded?: boolean
        onunfold?: () => void
        children: Snippet
    } = $props()

    const id = $props.id()
    const terms = $derived(given ?? contractTerms(contract))
    const Gap = 6
    const Gutter = 8
    const MaxWidth = 400

    let trigger: HTMLButtonElement | undefined = $state()
    let popup: HTMLElement | undefined = $state()
    // Pointed at, they close when the pointer leaves; a click keeps them.
    let shown: 'pointed' | 'kept' | undefined = $state()

    // Centres the terms under the contract, kept inside the window; above it when there is no
    // room below.
    function place() {
        if (!trigger || !popup) {
            return
        }
        const button = trigger.getBoundingClientRect()
        const width = Math.min(MaxWidth, innerWidth - 2 * Gutter)
        const centred = button.left + button.width / 2 - width / 2
        const left = Math.min(Math.max(centred, Gutter), innerWidth - Gutter - width)
        Object.assign(popup.style, { left: `${left}px`, width: `${width}px` })
        const height = popup.offsetHeight
        const below = button.bottom + Gap
        const top =
            below + height > innerHeight - Gutter && button.top - Gap - height >= Gutter
                ? button.top - Gap - height
                : below
        popup.style.top = `${top}px`
    }

    // The popover is a manual one, so it opens over the bid menu without closing it, wherever the
    // contract is named. The terms are drawn only while open, so they are measured once drawn.
    function show(how: 'pointed' | 'kept') {
        if (hideShown !== hide) {
            hideShown?.()
            hideShown = hide
        }
        shown = how
        popup?.showPopover()
        void tick().then(place)
    }

    function hide() {
        shown = undefined
        popup?.hidePopover()
        if (hideShown === hide) {
            hideShown = undefined
        }
    }

    function onPointerEnter(event: PointerEvent) {
        if (event.pointerType === 'mouse' && shown === undefined && !unfolded) {
            show('pointed')
        }
    }

    function onPointerLeave() {
        if (shown === 'pointed') {
            hide()
        }
    }

    // A click on terms opened by pointing keeps them open instead of closing them.
    function onClick() {
        if (onunfold) {
            hide()
            onunfold()
        } else if (shown === 'kept') {
            hide()
        } else {
            show('kept')
        }
    }

    function onPointerDownOutside(event: PointerEvent) {
        const at = event.target
        if (at instanceof Node && !trigger?.contains(at) && !popup?.contains(at)) {
            hide()
        }
    }

    // Escape closes the terms first, and the menu under them only when pressed again.
    function onKeyDown(event: KeyboardEvent) {
        if (event.key === 'Escape') {
            event.preventDefault()
            hide()
        }
    }

    // While they show, the terms stay under the contract as the page or a panel scrolls.
    $effect(() => {
        if (shown === undefined) {
            return
        }
        const listeners = new AbortController()
        const options = { capture: true, signal: listeners.signal }
        addEventListener('pointerdown', onPointerDownOutside, options)
        addEventListener('keydown', onKeyDown, options)
        addEventListener('scroll', place, { ...options, passive: true })
        addEventListener('resize', place, options)
        return () => listeners.abort()
    })

    $effect(() => () => {
        if (hideShown === hide) {
            hideShown = undefined
        }
    })
</script>

<!-- The terms first: the contract may be followed by a full stop, with no space between. -->
<div
    bind:this={popup}
    {id}
    class="terms"
    class:pointed={shown === 'pointed'}
    popover="manual"
    role="note"
    aria-label="Contract terms"
>
    {#if shown}
        <div class="title">{terms.title}</div>
        <TermLines lines={terms.lines} />
    {/if}
</div>

<button
    bind:this={trigger}
    type="button"
    class="contract"
    aria-expanded={onunfold ? unfolded : shown !== undefined}
    aria-controls={onunfold ? undefined : id}
    onpointerenter={onPointerEnter}
    onpointerleave={onPointerLeave}
    onclick={onClick}>{@render children()}</button
>

<style>
    .contract {
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        text-align: inherit;
        cursor: help;
    }

    .contract:focus-visible {
        outline: 1px solid rgb(232 195 90 / 0.7);
        outline-offset: 3px;
        border-radius: 3px;
    }

    .terms {
        position: fixed;
        inset: auto;
        margin: 0;
        padding: 8px 12px 10px;
        border: 1px solid rgb(241 231 207 / 0.25);
        border-radius: 8px;
        background: rgb(13 30 45 / 0.97);
        color: #f1e7cf;
        box-shadow: 0 4px 12px rgb(0 0 0 / 0.4);
        font-size: 0.85rem;
        font-weight: 400;
        line-height: 1.35;
        letter-spacing: normal;
        text-align: left;
        text-transform: none;
        white-space: normal;
    }

    /* The pointer passes through terms it opened, to the names they cover. */
    .pointed {
        pointer-events: none;
    }

    .title {
        margin-bottom: 4px;
        color: #e8c35a;
        font-weight: 600;
    }

    @media (max-width: 640px) {
        .terms {
            padding: 6px 10px 8px;
            font-size: 0.8rem;
        }
    }
</style>
