<script lang="ts">
    import { tick, type Snippet } from 'svelte'
    import type { Contract } from '@tabletop/vira'
    import { contractTerms } from '$lib/utils/contractSummary.js'

    // A contract named in the header, the action area or the bid menu, drawn as the plain text it
    // was. Pointing at it shows its terms below it; a click or tap keeps them open until a click
    // outside or Escape (after Königrufen's).
    let {
        contract,
        heading,
        children
    }: { contract: Contract; heading?: string; children: Snippet } = $props()

    const id = $props.id()
    const terms = $derived(contractTerms(contract))
    const Gap = 6
    const Gutter = 8
    const MaxWidth = 360

    let trigger: HTMLButtonElement | undefined = $state()
    let popup: HTMLElement | undefined = $state()
    let open = $state(false)
    // Opened by pointing, so it closes when the pointer leaves, unless a click keeps it.
    let fromHover = false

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

    function onBeforeToggle(event: ToggleEvent) {
        open = event.newState === 'open'
        if (!open) {
            fromHover = false
        }
    }

    // The terms are drawn only while open, so they are measured once drawn.
    function onToggle(event: ToggleEvent) {
        if (event.newState === 'open') {
            void tick().then(place)
        }
    }

    // Pointing never opens the terms over another open menu, which showing them would close,
    // unless the contract is in that menu, as in the bid menu.
    function onPointerEnter(event: PointerEvent) {
        const menus = [...document.querySelectorAll(':popover-open')]
        const clear = menus.every((menu) => trigger !== undefined && menu.contains(trigger))
        if (event.pointerType === 'mouse' && !open && clear) {
            fromHover = true
            popup?.showPopover()
        }
    }

    function onPointerLeave(event: PointerEvent) {
        if (event.pointerType === 'mouse' && fromHover) {
            popup?.hidePopover()
        }
    }

    // A click on terms opened by pointing keeps them open instead of closing them.
    function onClick(event: MouseEvent) {
        if (fromHover) {
            event.preventDefault()
            fromHover = false
        }
    }

    // Keeps the terms under the contract when the page or a panel around the game scrolls.
    function followScrolling() {
        const follow = () => open && place()
        addEventListener('scroll', follow, { capture: true, passive: true })
        return () => removeEventListener('scroll', follow, { capture: true })
    }
</script>

<svelte:window onresize={() => open && place()} />

<!-- The terms first: the contract may be followed by a full stop, with no space between. -->
<div
    bind:this={popup}
    {id}
    class="terms"
    popover="auto"
    aria-label="Contract terms"
    onbeforetoggle={onBeforeToggle}
    ontoggle={onToggle}
    {@attach followScrolling}
>
    {#if open}
        <div class="title">{heading ?? terms.title}</div>
        {#each terms.lines as line (line)}
            <p>{line}</p>
        {/each}
    {/if}
</div>

<button
    bind:this={trigger}
    type="button"
    class="contract"
    popovertarget={id}
    aria-expanded={open}
    aria-controls={id}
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
        padding: 8px 12px;
        border: 1px solid rgb(241 231 207 / 0.25);
        border-radius: 8px;
        background: rgb(13 30 45 / 0.97);
        color: #f1e7cf;
        box-shadow: 0 4px 12px rgb(0 0 0 / 0.4);
        font-family: ui-sans-serif, system-ui, sans-serif;
        font-size: 0.85rem;
        font-weight: 400;
        line-height: 1.35;
        letter-spacing: normal;
        text-align: left;
        text-transform: none;
        white-space: normal;
    }

    .title {
        margin-bottom: 4px;
        color: #e8c35a;
        font-weight: 600;
    }

    .terms p {
        margin: 0 0 4px;
    }

    @media (max-width: 640px) {
        .terms {
            padding: 6px 10px;
            font-size: 0.8rem;
        }
    }
</style>
