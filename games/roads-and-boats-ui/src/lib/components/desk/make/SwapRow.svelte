<script lang="ts">
    import type { Snippet } from 'svelte'
    import Icon from '../../ui/Icon.svelte'

    // Something that costs no goods: what is there, and what it turns into.
    let {
        verb,
        disabled = false,
        onpress,
        from,
        to
    }: {
        verb: string
        disabled?: boolean
        onpress: () => void
        from: Snippet
        to: Snippet
    } = $props()
</script>

<div class="swap">
    {@render from()}
    <span><Icon name="right" size={26} weight={3.6} /></span>
    <button type="button" class="rb-button" {disabled} onclick={onpress}
        >{verb}{@render to()}</button
    >
</div>

<style>
    .swap {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 12px;
        padding: 14px 0;
    }

    span {
        color: #fff;
    }

    button {
        min-height: 56px;
        padding: 0 16px;
    }

    .swap :global(img) {
        width: 48px;
        height: 48px;
        border: 2px solid var(--rb-ink);
        border-radius: 3px;
    }

    :global(.rb-plot) .swap {
        flex-wrap: wrap;
    }
</style>
