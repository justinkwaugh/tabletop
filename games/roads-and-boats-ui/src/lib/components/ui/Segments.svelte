<script lang="ts" generics="Option">
    import type { Snippet } from 'svelte'

    let {
        label,
        options,
        chosen,
        name,
        clearable = false,
        onchoose,
        children
    }: {
        label: string
        options: readonly Option[]
        chosen: Option | undefined
        name: (option: Option) => string
        clearable?: boolean
        onchoose: (option: Option) => void
        children?: Snippet<[Option]>
    } = $props()
</script>

<div class="segments" role="group" aria-label={label}>
    <span class="label">{label}</span>
    {#each options as option, index (index)}
        <button
            type="button"
            aria-pressed={option === chosen}
            aria-label={children ? name(option) : undefined}
            onclick={() => (clearable || option !== chosen) && onchoose(option)}
        >
            {#if children}{@render children(option)}{:else}{name(option)}{/if}
        </button>
    {/each}
</div>

<style>
    .segments {
        display: flex;
        flex: none;
        max-width: 100%;
        overflow-x: auto;
        border: 2px solid var(--rb-ink);
        border-radius: 4px;
        font-size: 15px;
        font-weight: 700;
        line-height: 1;
        color: var(--rb-ink);
        background: var(--rb-paper);
        scrollbar-width: none;
    }

    .label {
        align-self: center;
        padding: 0 7px;
        white-space: nowrap;
    }

    button {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: center;
        gap: 5px;
        min-width: 44px;
        min-height: 40px;
        padding: 2px 6px;
        border-left: 2px solid var(--rb-ink);
        touch-action: manipulation;
    }

    button[aria-pressed='true'] {
        color: var(--rb-paper);
        background: var(--rb-ink);
    }

    button:focus-visible {
        outline: 3px solid var(--rb-quiet);
        outline-offset: -4px;
    }
</style>
