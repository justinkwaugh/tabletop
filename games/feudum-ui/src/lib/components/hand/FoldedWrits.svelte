<script lang="ts">
    import WritFace from '$lib/components/pieces/WritFace.svelte'

    let {
        count,
        width,
        open,
        toggle
    }: {
        count: number
        width: number
        open: boolean
        toggle: () => void
    } = $props()
</script>

<button
    type="button"
    class="folded"
    class:open
    aria-label={open ? 'Fold your writs' : 'Your writs'}
    aria-expanded={open}
    data-writs-fold={open ? 'open' : 'folded'}
    onclick={toggle}
>
    <span data-mat-writs>
        <WritFace faceShown={false} {width} />
    </span>
    <span class="count" data-writs-count>{count}</span>
</button>

<style>
    .folded {
        position: relative;
        display: flex;
        min-width: 44px;
        min-height: 44px;
        align-items: center;
        justify-content: center;
        padding: 6px;
        border: 1.5px solid var(--feudum-frame);
        border-radius: 9px;
        background-color: color-mix(in srgb, var(--feudum-surface-raised) 92%, transparent);
        color: var(--feudum-text);
        line-height: 0;
    }

    .folded.open {
        padding: 0;
        border-color: transparent;
        background: none;
    }

    .count {
        position: absolute;
        right: 2px;
        bottom: 2px;
        min-width: 18px;
        padding: 0 3px;
        border-radius: 9px;
        background-color: var(--feudum-surface);
        font-size: 13px;
        font-weight: 700;
        line-height: 18px;
        text-align: center;
    }

    .folded.open .count {
        right: -6px;
        bottom: -4px;
        min-width: 24px;
        border-radius: 12px;
        font-size: 17px;
        line-height: 24px;
    }
</style>
