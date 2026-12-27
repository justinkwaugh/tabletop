<script lang="ts">
    import type { Snippet } from 'svelte'

    let {
        low = false,
        onclose,
        children
    }: { low?: boolean; onclose: () => void; children: Snippet } = $props()

    let popup: HTMLElement | undefined = $state()
    function pressed({ target }: PointerEvent) {
        if (target instanceof Node && !popup?.parentElement?.contains(target)) onclose()
    }
</script>

<svelte:window onpointerdown={pressed} />

<!-- Takes the press beside the popup, which would otherwise reach the board. -->
<button type="button" class="beside" tabindex="-1" aria-label="Close" onclick={onclose}></button>
<div class="popup" class:low bind:this={popup}>{@render children()}</div>

<style>
    .beside {
        position: fixed;
        inset: 0;
        z-index: 2;
    }

    .popup {
        position: absolute;
        top: 6px;
        right: calc(100% + 2px);
        z-index: 3;
        width: min(218px, 100cqw - 12px);
        padding: 7px 8px 9px;
        border: 1.5px solid var(--aq-ink);
        border-radius: 3px;
        color: var(--aq-ink);
        background: var(--aq-paper);
    }

    .low {
        top: auto;
        bottom: 6px;
    }

    .popup :global(h3) {
        margin: 0 3px 2px;
        font-family: var(--aq-display);
        font-size: 16px;
        font-weight: 600;
    }

    .popup :global(* + h3) {
        margin-top: 8px;
    }

    .popup :global(button) {
        display: flex;
        align-items: center;
        gap: 9px;
        width: 100%;
        min-height: 38px;
        padding: 0 5px;
        font-size: 15.5px;
        font-weight: 700;
    }

    .popup :global(.name) {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    @container stage (max-aspect-ratio: 1/1) {
        .popup {
            top: auto;
            right: auto;
            bottom: 100%;
            left: 6px;
        }

        .low {
            right: 6px;
            left: auto;
        }
    }
</style>
