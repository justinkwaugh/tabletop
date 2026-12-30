<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { Item } from '@tabletop/cannes'
    import ItemArt from '../ui/ItemArt.svelte'

    let {
        item,
        size,
        words,
        disabled,
        low = false,
        press,
        children
    }: {
        item: Item
        size: number
        words: string
        disabled: boolean
        low?: boolean
        press: () => void
        children: Snippet
    } = $props()
</script>

<button type="button" class:low {disabled} aria-label={words} title={words} onclick={press}
    ><ItemArt {item} {size} /><b>{@render children()}</b></button
>

<style>
    button {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        width: 100%;
        height: 100%;
        border-radius: 4px;
        touch-action: manipulation;
    }

    button:not(:disabled) {
        background: #fff;
        box-shadow: inset 0 0 0 2.5px var(--cn-gold);
    }

    button:disabled {
        color: var(--cn-quiet);
    }

    b {
        display: flex;
        gap: 1px;
        align-items: center;
        font-size: 16px;
        white-space: nowrap;
    }

    .low {
        gap: 3px;
    }

    .low b {
        gap: 0;
        font-size: 15px;
    }

    button:focus-visible {
        outline: 3px solid var(--cn-hole);
        outline-offset: 1px;
    }

    @media (hover: hover) {
        button:not(:disabled):hover {
            background: #fff6d4;
        }
    }
</style>
