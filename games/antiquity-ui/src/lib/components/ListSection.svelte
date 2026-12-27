<script lang="ts">
    import type { Snippet } from 'svelte'

    let {
        title,
        note,
        noteAtEnd = false,
        more,
        children
    }: {
        title: string
        note?: string
        noteAtEnd?: boolean
        more?: Snippet
        children: Snippet
    } = $props()
</script>

<section>
    <h3 class:apart={noteAtEnd || more}>
        <span
            >{title}
            {#if note && !noteAtEnd}<small>{note}</small>{/if}</span
        >
        {#if note && noteAtEnd}<small>{note}</small>{/if}
        {@render more?.()}
    </h3>
    <div class="rows">{@render children()}</div>
</section>

<style>
    section {
        color: var(--aq-list-text);
    }

    section + :global(section) {
        margin-top: 14px;
    }

    h3 {
        position: sticky;
        z-index: 1;
        top: 0;
        margin: 0;
        padding: 3px 5px 4px;
        font-family: var(--aq-display);
        font-size: 18px;
        font-weight: 600;
        font-variation-settings: 'opsz' 11;
        line-height: 1.2;
        border-bottom: 1px solid var(--aq-list-line);
        background: var(--aq-list-ground);
    }

    .apart {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
    }

    small {
        margin-left: 3px;
        font-family: var(--aq-body);
        font-size: 14.5px;
        font-weight: 500;
        color: var(--aq-list-quiet);
    }

    @container offers (height < 205px) {
        section {
            display: flex;
            flex: none;
            flex-direction: column;
        }

        section + :global(section) {
            margin: 0 0 0 18px;
        }

        h3 {
            left: 0;
            align-self: flex-start;
            padding: 0 5px 2px;
            border: 0;
            font-size: 15.5px;
            white-space: nowrap;
        }

        .rows {
            display: flex;
            flex: 1;
        }
    }
</style>
