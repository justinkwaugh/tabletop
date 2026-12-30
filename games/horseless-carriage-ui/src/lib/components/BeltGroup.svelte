<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { Zone } from '@tabletop/horseless-carriage'

    // Things of one kind on the belt, with what they are written under them.
    let {
        title,
        zone,
        last = false,
        children
    }: { title?: string; zone?: Zone; last?: boolean; children: Snippet } = $props()
</script>

<div class="group" class:last>
    <div class="things">{@render children()}</div>
    {#if title}<span class="title"
            >{#if zone}<i>{zone}</i>{/if}{title}</span
        >{/if}
</div>

<style>
    .group {
        display: flex;
        flex: none;
        flex-direction: column;
        min-width: 96px;
        padding: 0 14px;
        border-left: 2px dashed var(--hc-belt-line);
    }

    .group:first-child {
        padding-left: 0;
        border-left: 0;
    }

    .last {
        margin-left: auto;
        padding-right: 22px;
    }

    .things {
        display: flex;
        gap: 9px;
        align-items: flex-end;
        height: 104px;
        padding-bottom: 8px;
    }

    .title {
        display: flex;
        gap: 6px;
        align-items: center;
        height: 27px;
        font-size: 15.5px;
        white-space: nowrap;
    }

    i {
        display: grid;
        place-items: center;
        width: 19px;
        height: 19px;
        border-radius: 2px;
        font-family: var(--hc-display);
        font-size: 12px;
        font-style: normal;
        color: var(--hc-ink);
        background: var(--hc-on-belt);
    }

    :global(.belt.brief) .group {
        padding-inline: 11px;
    }

    :global(.belt.brief) .group:first-child {
        padding-left: 0;
    }

    :global(.belt.brief) .things {
        height: 74px;
        padding-bottom: 4px;
    }

    :global(.belt.brief) .title {
        height: 17px;
        font-size: 13.5px;
        line-height: 1;
    }

    /* What lies on the belt speaks for itself where it is all of a kind. */
    :global(.belt.brief) .group:only-child .things:not(:empty) {
        height: 100%;
        padding-block: 2px 0;
        align-items: center;
    }

    :global(.belt.brief) .group:only-child .things:not(:empty) + .title {
        display: none;
    }
</style>
