<script lang="ts">
    import type { Snippet } from 'svelte'

    // Which way cards run: a line thinning to an arrowhead, along a row of them or `down` beside
    // rows of them, with what lies at either end.
    let { start, end, down = false }: { start?: Snippet; end?: Snippet; down?: boolean } = $props()
</script>

<div class="rail" class:down>
    {@render start?.()}
    {#if down}
        <svg class="run" viewBox="0 0 8 100" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0.8 0L3.4 100H4.6L7.2 0Z"></path>
        </svg>
        <svg class="head" viewBox="0 0 8 7" aria-hidden="true">
            <path d="M0.4 0L4 7L7.6 0Z"></path>
        </svg>
    {:else}
        <svg class="run" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 0.8L100 3.4V4.6L0 7.2Z"></path>
        </svg>
        <svg class="head" viewBox="0 0 7 8" aria-hidden="true">
            <path d="M0 0.4L7 4L0 7.6Z"></path>
        </svg>
    {/if}
    {@render end?.()}
</div>

<style>
    .rail {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 11px;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--ct-ink-quiet);
    }

    /* The line takes whatever room is left, and asks for none. */
    .run {
        flex: 1 1 12px;
        width: 12px;
        min-width: 12px;
        height: 8px;
        margin-right: -7px;
    }

    .head {
        flex: none;
        width: 7px;
        height: 8px;
    }

    .down {
        flex-direction: column;
        height: 100%;
    }

    .down .run {
        width: 8px;
        height: 0;
        min-height: 12px;
        margin: 0 0 -7px;
    }

    .down .head {
        width: 8px;
        height: 7px;
    }

    .run path,
    .head path {
        fill: var(--ct-ink-quiet);
        opacity: 0.7;
    }
</style>
