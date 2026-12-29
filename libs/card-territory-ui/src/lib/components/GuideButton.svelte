<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import { assertExists } from '@tabletop/common'

    // The button to the title's rules summary, which opens under the turn panel and closes on its
    // cross or a tap anywhere else.
    let { guide }: { guide: Snippet } = $props()
    const uid = $props.id()
    const rulesId = `ct-rules-${uid}`
    let button: HTMLButtonElement | undefined = $state()
    let place = $state({ top: 0, middle: 0, room: 0 })
    let open = $state(false)
    // Full screen's dialog takes Escape to leave full screen before the popover can close on it.
    const closeOnEscapeFirst: Attachment<HTMLElement> = (panel) => {
        const escape = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || !panel.matches(':popover-open')) return
            event.preventDefault()
            event.stopPropagation()
            panel.hidePopover()
        }
        window.addEventListener('keydown', escape, true)
        return () => window.removeEventListener('keydown', escape, true)
    }
    function find(event: ToggleEvent) {
        open = event.newState === 'open'
        if (!open) return
        const panel = button?.closest('.turn-panel')
        assertExists(panel, 'The rules open from the turn panel')
        const box = panel.getBoundingClientRect()
        const below = box.bottom + 8
        // On a phone held sideways there is no room under it: the rules take the screen's height.
        const cramped = window.innerHeight - below < 240
        const top = cramped ? 8 : below
        place = {
            top,
            middle: cramped ? window.innerWidth / 2 : box.left + box.width / 2,
            room: window.innerHeight - top - 8
        }
    }
</script>

<button
    bind:this={button}
    type="button"
    popovertarget={rulesId}
    class={['opener', open && 'open']}
    aria-label="Rules summary"
    title="Rules summary"
>
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        <path class="mark" d="M8.9 9.3a3.1 3.1 0 1 1 4.5 2.8c-.9.45-1.4 1.05-1.4 2v.6"></path>
        <circle class="dot" cx="12" cy="17.6" r="1.25"></circle>
    </svg>
</button>
<div
    id={rulesId}
    popover="auto"
    onbeforetoggle={find}
    {@attach closeOnEscapeFirst}
    class="rules"
    style:top="{place.top}px"
    style:left="{place.middle}px"
    style:--room="{place.room}px"
>
    <!-- Only while shown: it is long, and its words would be the prompt's to a screen reader. -->
    {#if open}{@render guide()}{/if}
    <button
        type="button"
        class="close"
        aria-label="Close the rules"
        popovertarget={rulesId}
        popovertargetaction="hide"
        ><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"
            ><path d="M3 3l10 10M13 3L3 13"></path></svg
        ></button
    >
</div>

<style>
    .rules {
        position: fixed;
        inset: auto;
        margin: 0;
        border: 1px solid var(--ct-panel-edge);
        border-radius: 6px;
        overflow: hidden;
        translate: -50%;
        color: inherit;
        background: var(--ct-panel);
        box-shadow: var(--ct-panel-shadow);
    }
    /* No further than the screen's foot. */
    .rules > :global(.guide) {
        max-height: min(max(70dvh, 480px), var(--room));
    }
    .close {
        position: absolute;
        top: 6px;
        right: 8px;
        padding: 8px;
        border-radius: 8px;
        background: var(--ct-panel);
        color: var(--ct-ink);
    }
    .close path {
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
    }
    /* Bare, as the arrows beside it: a ring round it stands taller than the heading's line. */
    .opener {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        width: 28px;
        height: 24px;
        border-radius: 6px;
        color: var(--ct-table-ink);
    }
    .opener.open {
        background: rgb(239 230 208 / 0.15);
    }
    .mark {
        fill: none;
        stroke: currentColor;
        stroke-width: 2.2;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    .dot {
        fill: currentColor;
    }
</style>
