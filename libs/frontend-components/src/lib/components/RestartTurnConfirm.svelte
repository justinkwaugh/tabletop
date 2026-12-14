<script lang="ts">
    import { popoverBelowEnd } from '$lib/utils/popoverPlacement.js'

    // The question a Restart turn button asks before it undoes, opened by that button's
    // `popovertarget`. A title words the question and does the restart; the look comes from the
    // `--header-popover-*` properties, as the Redo list's does.
    let {
        id,
        anchor,
        question,
        detail,
        onconfirm,
        disabled = false,
        open = $bindable(false),
        width = 270
    }: {
        id: string
        anchor: HTMLElement | undefined
        question: string
        detail: string
        onconfirm: () => void
        disabled?: boolean
        open?: boolean
        width?: number
    } = $props()

    let panel: HTMLDivElement | undefined = $state()
    let place = $state({ right: 0, top: 0 })

    function prepare(event: ToggleEvent) {
        open = event.newState === 'open'
        if (open && anchor) place = popoverBelowEnd(anchor, width)
    }

    function confirm() {
        panel?.hidePopover()
        onconfirm()
    }
</script>

<div
    {id}
    bind:this={panel}
    class="confirm"
    role="dialog"
    aria-label="Restart turn"
    popover="auto"
    onbeforetoggle={prepare}
    style:top="{place.top}px"
    style:right="{place.right}px"
    style:width="min({width}px, 100vw - 16px)"
>
    <p><strong>{question}</strong> {detail}</p>
    <div class="choices">
        <button type="button" popovertarget={id} popovertargetaction="hide">Cancel</button>
        <button type="button" class="solid" {disabled} onclick={confirm}>Restart turn</button>
    </div>
</div>

<style>
    .confirm {
        position: fixed;
        inset: auto;
        margin: 0;
        padding: 10px 12px;
        border: var(--header-popover-border, 1px solid #b8a995);
        border-radius: var(--header-popover-radius, 8px);
        background: var(--header-popover-surface, #fffaf3);
        color: var(--header-popover-text, #3d2f24);
        box-shadow: var(--header-popover-shadow, none);
        font-family: var(--header-popover-font, inherit);
        font-size: var(--header-popover-size, 13px);
        line-height: 1.4;
    }
    p {
        margin: 0;
    }
    strong {
        display: block;
        color: var(--header-popover-accent, inherit);
        font-family: var(--header-popover-heading-font, inherit);
        font-size: var(--header-popover-heading-size, inherit);
        font-weight: var(--header-popover-heading-weight, 650);
        letter-spacing: var(--header-popover-heading-spacing, normal);
        text-transform: var(--header-popover-heading-transform, none);
    }
    .choices {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        margin-top: 10px;
    }
    button {
        padding: var(--header-popover-button-padding, 5px 10px);
        border: var(--header-popover-button-border, 0);
        border-radius: var(--header-popover-button-radius, 5px);
        background: var(--header-popover-button-surface, transparent);
        color: var(--header-popover-button-text, inherit);
        font-family: inherit;
        font-size: var(--header-popover-button-size, inherit);
        font-weight: var(--header-popover-button-weight, 600);
        letter-spacing: var(--header-popover-button-spacing, normal);
        text-transform: var(--header-popover-button-transform, none);
        cursor: pointer;
    }
    button:hover:enabled {
        background: var(--header-popover-hover, #efe7db);
    }
    button:focus-visible {
        outline: 2px solid var(--header-popover-focus, currentColor);
        outline-offset: 2px;
    }
    .solid,
    .solid:hover:enabled {
        border: var(--header-popover-solid-border, var(--header-popover-button-border, 0));
        background: var(--header-popover-solid, #695543);
        color: var(--header-popover-solid-text, #fffaf3);
    }
    button:disabled {
        opacity: 0.45;
        cursor: not-allowed;
    }
</style>
