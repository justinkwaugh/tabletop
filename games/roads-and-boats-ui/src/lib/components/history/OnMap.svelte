<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // A line of the history that opens the map as it was then.
    let { line, children }: { line: string; children: Snippet } = $props()

    const { past } = getGameSession()

    const isRead = $derived(past.line?.key === line)

    const staysInSight: Attachment<HTMLElement> = (node) => {
        if (isRead) node.scrollIntoView({ block: 'nearest' })
    }
</script>

<button
    type="button"
    aria-pressed={isRead}
    title="Show on the map"
    onclick={() => past.toggle(line)}
    {@attach staysInSight}><span>{@render children()}</span></button
>

<style>
    button {
        display: flex;
        align-items: center;
        gap: 5px;
        width: 100%;
        padding: 6px 8px 6px 12px;
        font-weight: inherit;
        text-align: left;
        touch-action: manipulation;
        scroll-margin-block: 44px 8px;
    }

    span {
        flex: 1;
        min-width: 0;
    }

    /* The outline of a tile. A long game has hundreds, so it is no element of its own. */
    button::after {
        flex: none;
        width: 11px;
        height: 12.7px;
        margin-inline: 2px;
        background: var(--rb-off);
        clip-path: polygon(
            evenodd,
            50% 0,
            100% 25%,
            100% 75%,
            50% 100%,
            0 75%,
            0 25%,
            50% 0,
            50% 13.6%,
            13.6% 31.8%,
            13.6% 68.2%,
            50% 86.4%,
            86.4% 68.2%,
            86.4% 31.8%,
            50% 13.6%
        );
        content: '';
    }

    @media (hover: hover) {
        button:hover {
            background: var(--rb-board);
        }

        button:hover::after {
            background: var(--rb-ink);
        }
    }

    button[aria-pressed='true'] {
        background: var(--rb-board-low);
    }

    [aria-pressed='true']::after {
        background: var(--rb-ink);
    }

    button:focus-visible {
        outline: 3px solid var(--rb-quiet);
        outline-offset: -3px;
    }
</style>
