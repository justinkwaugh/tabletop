<script lang="ts" generics="Step">
    import type { Snippet } from 'svelte'
    import { closeOnOutsidePressOrEscape, holdFocus } from '$lib/utils/holdPopover.js'
    import { popoverBelowEnd } from '$lib/utils/popoverPlacement.js'

    let {
        id,
        anchor,
        onclose,
        heading,
        width,
        steps,
        key,
        disabled,
        pressable = () => true,
        onpress,
        pressTakesAllBefore = false,
        pointed = $bindable(),
        row,
        aside,
        footer
    }: {
        id: string
        anchor: HTMLElement | undefined
        onclose: () => void
        heading: string
        width: number
        steps: readonly Step[]
        key: (step: Step) => string
        disabled: boolean
        pressable?: (step: Step) => boolean
        onpress: (index: number) => void
        pressTakesAllBefore?: boolean
        pointed?: number
        row: Snippet<[step: Step]>
        aside?: Snippet<[step: Step, index: number]>
        footer?: Snippet
    } = $props()

    // A manual popover, because a list opened by holding its button must outlast the release.
    function openWhileMounted(panel: HTMLDivElement) {
        if (anchor) {
            const place = popoverBelowEnd(anchor, width)
            panel.style.top = `${place.top}px`
            panel.style.right = `${place.right}px`
        }
        panel.showPopover()
        const returnFocus = holdFocus(panel)
        const stopListening = closeOnOutsidePressOrEscape(panel, anchor, onclose)
        return () => {
            stopListening()
            returnFocus()
        }
    }
</script>

<div
    {id}
    class="step-list"
    popover="manual"
    role="dialog"
    tabindex="-1"
    aria-label={heading}
    style:width="min({width}px, 100vw - 16px)"
    {@attach openWhileMounted}
>
    <p class="heading">{heading}</p>
    <ol>
        {#each steps as step, index (key(step))}
            <li
                class:waiting={!pressable(step)}
                class:reached={pressTakesAllBefore && pointed !== undefined && index <= pointed}
            >
                {#if pressable(step)}
                    <button
                        type="button"
                        class="step"
                        {disabled}
                        onmouseenter={() => (pointed = index)}
                        onmouseleave={() => (pointed = undefined)}
                        onfocus={() => (pointed = index)}
                        onblur={() => (pointed = undefined)}
                        onclick={() => onpress(index)}
                    >
                        <span class="number">{index + 1}</span>
                        <span class="told">{@render row(step)}</span>
                    </button>
                {:else}
                    <div class="step">
                        <span class="number">{index + 1}</span>
                        <span class="told">{@render row(step)}</span>
                    </div>
                {/if}
                {@render aside?.(step, index)}
            </li>
        {/each}
    </ol>
    {#if footer}
        <div class="footer">{@render footer()}</div>
    {/if}
</div>

<style>
    .step-list {
        position: fixed;
        inset: auto;
        margin: 0;
        max-height: min(70dvh, 440px);
        padding: 8px;
        border: var(--header-popover-border, 1px solid #b8a995);
        border-radius: var(--header-popover-radius, 8px);
        background: var(--header-popover-surface, #fffaf3);
        color: var(--header-popover-text, #3d2f24);
        box-shadow: var(--header-popover-shadow, none);
        font-family: var(--header-popover-font, inherit);
        font-size: var(--header-popover-size, 13px);
    }
    .step-list:focus {
        outline: none;
    }
    .heading {
        margin: 0;
        padding: 0 4px 4px;
        color: var(--header-popover-accent, inherit);
        font-family: var(--header-popover-heading-font, inherit);
        font-size: var(--header-popover-heading-size, inherit);
        font-weight: var(--header-popover-heading-weight, 650);
        letter-spacing: var(--header-popover-heading-spacing, normal);
        text-transform: var(--header-popover-heading-transform, none);
    }
    .step-list:popover-open {
        display: flex;
        flex-direction: column;
    }
    ol {
        min-height: 0;
        margin: 0;
        padding: 0;
        overflow-y: auto;
        list-style: none;
    }
    li {
        display: flex;
        align-items: center;
        gap: 4px;
        border-top: 1px solid var(--header-popover-row-rule, var(--header-popover-rule, #d8cbb8));
    }
    li:first-child {
        border-top-color: var(--header-popover-rule, #d8cbb8);
    }
    .step {
        display: flex;
        flex: 1 1 auto;
        min-width: 0;
        align-items: baseline;
        gap: 8px;
        padding: 7px 4px;
        border: 0;
        border-radius: 5px;
        background: none;
        color: inherit;
        font: inherit;
        line-height: 1.35;
        text-align: left;
    }
    .step-list :global(button) {
        cursor: pointer;
    }
    .step-list :global(button:hover:enabled),
    .reached button.step:enabled {
        background: var(--header-popover-hover, #efe7db);
    }
    button.step:focus-visible {
        outline: 2px solid var(--header-popover-focus, currentColor);
        outline-offset: 1px;
    }
    .step-list :global(button:disabled) {
        opacity: 0.45;
        cursor: not-allowed;
    }
    .waiting .step {
        color: var(--header-popover-dim, #7d6a58);
    }
    .number {
        flex: none;
        min-width: 1.1em;
        color: var(--header-popover-number, var(--header-popover-accent, inherit));
        font-family: var(--header-popover-heading-font, inherit);
    }
    .told {
        flex: 1 1 auto;
        min-width: 0;
    }
    .footer {
        display: flex;
        justify-content: flex-end;
        padding-top: 8px;
        border-top: 1px solid var(--header-popover-rule, #d8cbb8);
    }
</style>
