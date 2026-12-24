<script lang="ts">
    import type { Snippet } from 'svelte'
    import { modal } from '$lib/utils/modal.js'

    // The dialogs of the table share one frame: a flat wool sheet with a heading and Close.
    let {
        title,
        width = 460,
        testid,
        onclose,
        foot,
        children
    }: {
        title: string
        width?: number
        testid: string
        onclose: () => void
        // Stays in view under what scrolls.
        foot?: Snippet
        children: Snippet
    } = $props()
</script>

<dialog
    class="pp-table frame"
    aria-label={title}
    data-testid={testid}
    style:--width="{width}px"
    {@attach modal}
    {onclose}
    onclick={(event) => {
        if (event.target === event.currentTarget) onclose()
    }}
>
    <div class="sheet">
        <header>
            <h2>{title}</h2>
            <button type="button" class="pp-button quiet small" onclick={onclose}>Close</button>
        </header>
        <div class="body">{@render children()}</div>
        {#if foot}<footer>{@render foot()}</footer>{/if}
    </div>
</dialog>

<style>
    .frame {
        text-align: left;
        width: min(var(--width), 100vw - 12px);
        max-width: none;
        max-height: calc(100dvh - 20px);
        margin: auto;
        padding: 0;
        border: 1px solid var(--pp-edge);
        border-radius: 6px;
        background: var(--pp-wool);
        color: var(--pp-ivory);
        overflow: hidden;
        /* iOS hands a drag to the table behind wherever the sheet has nothing to scroll. */
        overscroll-behavior: contain;
        touch-action: pinch-zoom;
    }
    .frame::backdrop {
        touch-action: pinch-zoom;
        background: rgb(12 8 10 / 0.74);
    }
    .sheet {
        display: flex;
        flex-direction: column;
        max-height: calc(100dvh - 22px);
    }
    header {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 12px 9px 16px;
        border-bottom: 1px solid var(--pp-edge);
    }
    h2 {
        flex: 1;
        min-width: 0;
        margin: 0;
        font-family: var(--pp-display);
        font-size: 20px;
        font-weight: 400;
        line-height: 1.15;
    }
    .body {
        position: relative;
        flex: 1 1 auto;
        min-height: 0;
        padding: 14px 16px 16px;
        overflow-y: auto;
        overscroll-behavior: contain;
        touch-action: pan-y pinch-zoom;
    }
    footer {
        flex-shrink: 0;
        padding: 10px 16px 12px;
        border-top: 1px solid var(--pp-edge);
        background: var(--pp-night);
    }
    /* A point over on touch screens, so that a sheet whose text fits still takes the drag itself. */
    @media (pointer: coarse) {
        .body::after {
            content: '';
            position: absolute;
            top: 100%;
            left: 0;
            width: 1px;
            height: 1px;
        }
    }
    @media (max-width: 639px) {
        .body {
            padding: 12px;
        }
        footer {
            padding: 10px 12px;
        }
    }
</style>
