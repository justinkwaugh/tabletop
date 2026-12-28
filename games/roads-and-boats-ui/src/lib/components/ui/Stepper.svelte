<script lang="ts">
    import type { Snippet } from 'svelte'
    import Icon from './Icon.svelte'

    let {
        label,
        title,
        value,
        min,
        max = Infinity,
        step = 1,
        onchange,
        children
    }: {
        label: string
        // What stands before it, for all to read.
        title?: string
        value: number
        min: number
        max?: number
        step?: number
        onchange: (value: number) => void
        children?: Snippet
    } = $props()
</script>

<div class="stepper" role="group" aria-label={label}>
    {#if title}<span class="title" aria-hidden="true">{title}</span>{/if}
    <button
        type="button"
        aria-label="{label}: fewer"
        disabled={value <= min}
        onclick={() => onchange(value - step)}><Icon name="minus" size={19} weight={3.2} /></button
    >
    <span class="value" aria-live="polite"
        >{#if children}{@render children()}{/if}<b>{value}</b>{#if title}<small>of {max}</small
            >{/if}</span
    >
    <button
        type="button"
        aria-label="{label}: more"
        disabled={value >= max}
        onclick={() => onchange(value + step)}><Icon name="plus" size={19} weight={3.2} /></button
    >
</div>

<style>
    .stepper {
        display: inline-flex;
        flex: none;
        align-items: stretch;
        border: 2px solid var(--rb-ink);
        border-radius: 4px;
        color: var(--rb-ink);
        background: var(--rb-paper);
    }

    button {
        display: grid;
        place-items: center;
        width: 40px;
        min-height: 40px;
        touch-action: manipulation;
    }

    button:disabled {
        color: var(--rb-off);
    }

    button:focus-visible {
        outline: 3px solid var(--rb-quiet);
        outline-offset: -4px;
    }

    .value {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        min-width: 32px;
        padding: 0 7px;
        border-inline: 2px solid var(--rb-ink);
        font-size: 15px;
        font-weight: 700;
        white-space: nowrap;
    }

    .title {
        align-self: center;
        padding: 0 8px;
        font-size: 15px;
        font-weight: 700;
        line-height: 1;
        white-space: nowrap;
    }

    .title + button {
        border-left: 2px solid var(--rb-ink);
    }

    small {
        font-size: 14px;
        font-weight: 700;
        color: var(--rb-quiet);
    }

    b {
        font: 900 20px/1 var(--rb-cut);
    }
</style>
