<script lang="ts">
    import { nextTabIndex } from '$lib/utils/tabNavigation'
    import type { SeriesView } from '$lib/utils/seriesLobby'
    import { m } from '$lib/paraglide/messages'

    let {
        id,
        label,
        view,
        titleCount,
        onselect
    }: {
        id: string
        label: string
        view: SeriesView
        titleCount: number
        onselect: (view: SeriesView) => void
    } = $props()

    const TABS: { view: SeriesView; label: () => string }[] = [
        { view: 'titles', label: m.library_titles },
        { view: 'lobby', label: m.library_series_tab_lobby },
        { view: 'finished', label: m.library_series_tab_finished }
    ]

    function moveTab(event: KeyboardEvent, index: number) {
        const next = nextTabIndex(event.key, index, TABS.length)
        if (next === undefined) return
        event.preventDefault()
        onselect(TABS[next].view)
        document.getElementById(`${id}-${TABS[next].view}`)?.focus()
    }
</script>

<div class="collection-tabs lobby-tabs" role="tablist" aria-label={label}>
    {#each TABS as tab, index (tab.view)}
        <button
            class="collection-tab"
            id={`${id}-${tab.view}`}
            role="tab"
            aria-selected={view === tab.view}
            aria-controls={`${id}-panel`}
            tabindex={view === tab.view ? 0 : -1}
            onclick={() => onselect(tab.view)}
            onkeydown={(event) => moveTab(event, index)}
        >
            {tab.label()}
            {#if tab.view === 'titles'}<span class="tab-count">{titleCount}</span>{/if}
        </button>
    {/each}
</div>

<style>
    .lobby-tabs {
        margin: -8px 0 24px;
        border-bottom: 1px solid var(--color-gray-700);
    }
    .collection-tab {
        color: var(--color-gray-400);
        border-color: transparent;
    }
    .collection-tab:hover {
        color: var(--color-gray-100);
    }
    .collection-tab[aria-selected='true'] {
        color: var(--color-gray-100);
        border-color: var(--color-blue-400);
    }
    .tab-count {
        margin-left: 6px;
        font-size: 12px;
        color: var(--color-gray-400);
    }
    @media (max-width: 640px) {
        .lobby-tabs {
            margin-bottom: 16px;
        }
    }
</style>
