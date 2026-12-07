<script lang="ts">
    import type { GameCatalogEntry } from '@tabletop/common'
    import type { SeriesGroup } from '$lib/utils/libraryTitles'
    import {
        pickerSeries,
        pickerTitles,
        selectedTitleIds,
        shortTitleName,
        toggleSeries,
        toggleTitle,
        type PickerSeries,
        type PickerTitle,
        type TitleGameCounts,
        type TitleSelection
    } from '$lib/utils/seriesLobby'
    import { m } from '$lib/paraglide/messages'

    const NOTHING_SELECTED: TitleSelection = { titleIds: [], seriesIds: [] }

    let {
        titles,
        seriesGroups = [],
        counts,
        selection,
        onchange
    }: {
        titles: GameCatalogEntry[]
        seriesGroups?: SeriesGroup[]
        counts: Map<string, TitleGameCounts>
        selection: TitleSelection
        onchange: (selection: TitleSelection) => void
    } = $props()

    const id = $props.id()
    let open = $state(false)
    let search = $state('')
    let toggle: HTMLButtonElement | undefined = $state()
    let panel: HTMLDivElement | undefined = $state()
    const groups = $derived(pickerTitles(titles, counts, search))
    const seriesOptions = $derived(pickerSeries(seriesGroups, counts, search))
    const covered = $derived(selectedTitleIds(selection, seriesGroups))
    const throughSeries = $derived(selectedTitleIds({ ...selection, titleIds: [] }, seriesGroups))
    const selectedSeries = $derived(
        seriesGroups.filter((group) => selection.seriesIds.includes(group.series.id))
    )
    const selectedTitles = $derived(titles.filter((title) => selection.titleIds.includes(title.id)))
    const anySelected = $derived(covered.size > 0)
    const chipCount = $derived(selectedSeries.length + selectedTitles.length)
    const withOpenTables = $derived(
        titles.filter((title) => (counts.get(title.id)?.open ?? 0) > 0).map((title) => title.id)
    )

    function close() {
        open = false
        search = ''
        toggle?.focus()
    }

    function closeOnOutsidePointer(event: PointerEvent) {
        if (!open || !(event.target instanceof Node)) return
        if (panel?.contains(event.target) || toggle?.contains(event.target)) return
        close()
    }

    function closeOnEscape(event: KeyboardEvent) {
        if (open && event.key === 'Escape') close()
    }

    function focusSearch(input: HTMLInputElement) {
        if (window.matchMedia('(pointer: fine)').matches) input.focus()
    }
</script>

<svelte:window onpointerdown={closeOnOutsidePointer} onkeydown={closeOnEscape} />

{#snippet optionCounts(counts: TitleGameCounts)}
    <span class="option-counts">
        {#if counts.open > 0}<b>{m.create_game_open_tables({ count: counts.open })}</b>{/if}
        {#if counts.open > 0 && counts.inProgress > 0}<span aria-hidden="true"> · </span>{/if}
        {#if counts.inProgress > 0}{m.library_picker_in_progress({
                count: counts.inProgress
            })}{/if}
    </span>
{/snippet}

{#snippet seriesOption({ group, counts }: PickerSeries)}
    <label class="option">
        <input
            type="checkbox"
            checked={selection.seriesIds.includes(group.series.id)}
            onchange={() => onchange(toggleSeries(selection, group))}
        />
        <img src={group.titles[0].thumbnailUrl} alt="" />
        <span class="option-name"
            >{group.series.name}
            <span class="option-detail">{m.title_count({ count: group.titles.length })}</span></span
        >
        {@render optionCounts(counts)}
    </label>
{/snippet}

{#snippet titleOption({ entry, counts }: PickerTitle)}
    <label class="option">
        <input
            type="checkbox"
            checked={covered.has(entry.id)}
            disabled={throughSeries.has(entry.id)}
            onchange={() => onchange(toggleTitle(selection, entry.id))}
        />
        <img src={entry.thumbnailUrl} alt="" />
        <span class="option-name">{entry.metadata.name}</span>
        {@render optionCounts(counts)}
    </label>
{/snippet}

<div class="picker">
    <button
        bind:this={toggle}
        class="toggle"
        class:filtered={anySelected}
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onclick={() => (open ? close() : (open = true))}
    >
        {anySelected
            ? m.library_picker_titles_selected({ count: covered.size })
            : m.library_picker_all_titles()}
        <span class="caret" aria-hidden="true">▾</span>
    </button>
    {#if open}
        <div class="scrim" aria-hidden="true"></div>
        <div
            bind:this={panel}
            id={`${id}-panel`}
            class="panel"
            role="dialog"
            aria-label={m.library_titles()}
        >
            <div class="sheet-heading">
                <span>{m.library_titles()}</span>
            </div>
            <input
                class="search"
                type="search"
                placeholder={m.create_game_search_placeholder({ count: titles.length })}
                aria-label={m.create_game_search_label()}
                bind:value={search}
                {@attach focusSearch}
            />
            <div class="presets">
                <button aria-pressed={!anySelected} onclick={() => onchange(NOTHING_SELECTED)}
                    >{m.library_picker_all()}</button
                >
                {#if withOpenTables.length > 0}
                    <button onclick={() => onchange({ titleIds: withOpenTables, seriesIds: [] })}
                        >{m.library_picker_has_open_tables()}</button
                    >
                {/if}
            </div>
            <div class="options">
                {#if seriesOptions.length > 0}
                    <p class="group">{m.library_picker_series()}</p>
                    {#each seriesOptions as option (option.group.series.id)}{@render seriesOption(
                            option
                        )}{/each}
                {/if}
                {#if groups.active.length > 0}
                    <p class="group">{m.library_picker_with_games()}</p>
                    {#each groups.active as title (title.entry.id)}{@render titleOption(
                            title
                        )}{/each}
                {/if}
                {#if groups.quiet.length > 0}
                    <p class="group">{m.library_picker_no_games()}</p>
                    {#each groups.quiet as title (title.entry.id)}{@render titleOption(
                            title
                        )}{/each}
                {/if}
                {#if seriesOptions.length + groups.active.length + groups.quiet.length === 0}
                    <p class="no-match">{m.create_game_no_match({ search: search.trim() })}</p>
                {/if}
            </div>
            <div class="footer">
                <button
                    class="clear"
                    disabled={!anySelected}
                    onclick={() => onchange(NOTHING_SELECTED)}>{m.library_picker_clear()}</button
                >
                <button class="done" onclick={close}>{m.library_picker_show_games()}</button>
            </div>
        </div>
    {/if}
</div>
{#each selectedSeries as group (group.series.id)}
    <span class="chip">
        <img src={group.titles[0].thumbnailUrl} alt="" />
        {group.series.name}
        <button
            aria-label={m.library_picker_remove({ name: group.series.name })}
            onclick={() => onchange(toggleSeries(selection, group))}>✕</button
        >
    </span>
{/each}
{#each selectedTitles as title (title.id)}
    <span class="chip">
        <img src={title.thumbnailUrl} alt="" />
        {shortTitleName(title.metadata)}
        <button
            aria-label={m.library_picker_remove({ name: title.metadata.name })}
            onclick={() => onchange(toggleTitle(selection, title.id))}>✕</button
        >
    </span>
{/each}
{#if chipCount > 1}
    <button class="clear-chips" onclick={() => onchange(NOTHING_SELECTED)}
        >{m.library_picker_clear()}</button
    >
{/if}

<style>
    .picker {
        position: relative;
    }
    .toggle {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-height: 32px;
        padding: 0 10px;
        border: 1px solid var(--color-gray-600);
        border-radius: 8px;
        background: var(--color-gray-800);
        color: var(--color-gray-200);
        font-size: 13px;
    }
    .toggle.filtered {
        border-color: var(--color-blue-400);
    }
    .caret {
        color: var(--color-gray-400);
        font-size: 11px;
    }
    .panel {
        position: absolute;
        top: calc(100% + 6px);
        left: 0;
        z-index: 30;
        display: flex;
        flex-direction: column;
        width: 420px;
        max-height: min(560px, 70vh);
        border: 1px solid var(--color-gray-600);
        border-radius: 12px;
        background: var(--color-gray-800);
        box-shadow: 0 18px 40px #0009;
    }
    .scrim,
    .sheet-heading {
        display: none;
    }
    .search {
        margin: 12px 12px 8px;
        padding: 7px 10px;
        border: 1px solid var(--color-gray-600);
        border-radius: 8px;
        background: var(--color-gray-900);
        color: var(--color-gray-100);
        font-size: 14px;
    }
    .search:focus {
        border-color: var(--color-blue-400);
        outline: none;
        box-shadow: none;
    }
    .presets {
        display: flex;
        gap: 6px;
        padding: 0 12px 10px;
        border-bottom: 1px solid var(--color-gray-700);
    }
    .presets button {
        padding: 3px 10px;
        border: 1px solid var(--color-gray-600);
        border-radius: 999px;
        color: var(--color-gray-300);
        font-size: 12px;
    }
    .presets button[aria-pressed='true'] {
        border-color: var(--color-blue-400);
        background: #1e3a8a55;
        color: var(--color-blue-200);
    }
    .options {
        flex: 1;
        overflow-y: auto;
        overscroll-behavior: contain;
        padding-bottom: 6px;
    }
    .group {
        padding: 10px 14px 4px;
        color: var(--color-gray-500);
        font-size: 11px;
        letter-spacing: 0.05em;
        text-transform: uppercase;
    }
    .option {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 6px 14px;
        color: var(--color-gray-200);
        font-size: 13px;
        cursor: pointer;
    }
    .option:hover {
        background: #37415180;
    }
    .option input {
        flex-shrink: 0;
        border-radius: 4px;
    }
    .option img {
        flex-shrink: 0;
        width: 26px;
        height: 26px;
        object-fit: contain;
    }
    .option-name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .option-detail {
        margin-left: 6px;
        color: var(--color-gray-500);
        font-size: 11px;
    }
    .option:has(input:disabled) {
        cursor: default;
    }
    .option input:disabled {
        opacity: 0.5;
    }
    .option-counts {
        flex-shrink: 0;
        color: var(--color-gray-500);
        font-size: 11px;
    }
    .option-counts b {
        color: var(--color-green-400);
        font-weight: 500;
    }
    .no-match {
        padding: 16px 14px;
        color: var(--color-gray-400);
        font-size: 13px;
    }
    .footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 10px 14px;
        border-top: 1px solid var(--color-gray-700);
    }
    .clear,
    .clear-chips {
        color: var(--color-blue-300);
        font-size: 13px;
        font-weight: 500;
    }
    .clear:disabled {
        color: var(--color-gray-500);
    }
    .done {
        padding: 5px 14px;
        border-radius: 6px;
        background: var(--color-blue-600);
        color: white;
        font-size: 13px;
        font-weight: 500;
    }
    .chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 3px 4px 3px 4px;
        border: 1px solid var(--color-blue-400);
        border-radius: 999px;
        background: #1e3a8a55;
        color: var(--color-blue-200);
        font-size: 12px;
    }
    .chip img {
        width: 20px;
        height: 20px;
        object-fit: contain;
    }
    .chip button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 20px;
        height: 20px;
        border-radius: 50%;
        color: var(--color-blue-300);
        font-size: 11px;
    }
    .chip button:hover {
        background: #1e3a8a;
    }
    button:focus-visible,
    .option:has(input:focus-visible) {
        outline: 2px solid var(--color-blue-300);
        outline-offset: 2px;
    }
    @media (max-width: 640px) {
        .scrim {
            display: block;
            position: fixed;
            inset: 0;
            z-index: 29;
            background: #000a;
        }
        .panel {
            position: fixed;
            top: auto;
            right: 0;
            bottom: 0;
            left: 0;
            width: auto;
            max-height: 82dvh;
            border-bottom: 0;
            border-radius: 16px 16px 0 0;
        }
        .sheet-heading {
            display: block;
            padding: 16px 16px 0;
            color: var(--color-gray-100);
            font-size: 16px;
            font-weight: 600;
        }
        .search {
            margin-inline: 16px;
            font-size: 16px;
        }
        .presets {
            padding-inline: 16px;
        }
        .option {
            padding: 9px 16px;
            font-size: 14px;
        }
        .footer {
            padding: 12px 16px calc(14px + env(safe-area-inset-bottom));
        }
        .done {
            padding: 8px 18px;
            font-size: 14px;
        }
    }
</style>
