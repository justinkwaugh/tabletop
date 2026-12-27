<script lang="ts">
    import type { Snippet } from 'svelte'

    let {
        label,
        pressed,
        onpress,
        children
    }: {
        label?: string
        pressed?: boolean
        onpress?: () => void
        children: Snippet
    } = $props()
</script>

{#if onpress}
    <button type="button" class="sign" aria-label={label} aria-pressed={pressed} onclick={onpress}
        >{@render children()}</button
    >
{:else}<span class="sign">{@render children()}</span>{/if}

<style>
    .sign {
        display: inline-flex;
        flex: none;
        align-items: center;
        gap: 5px;
        min-height: 32px;
        max-width: 100%;
        margin-bottom: 12px;
        padding: 0 8px;
        border: 2px solid var(--rb-ink);
        border-radius: 3px;
        font-size: 15.5px;
        font-weight: 700;
        line-height: 1.05;
        background: var(--rb-paper);
    }

    button.sign {
        min-height: 40px;
        touch-action: manipulation;
    }

    .sign[aria-pressed='true'] {
        color: var(--rb-paper);
        background: var(--rb-ink);
    }

    button.sign:focus-visible {
        outline: 3px solid #fff;
        outline-offset: 1px;
    }
</style>
