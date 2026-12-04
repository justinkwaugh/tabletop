<script lang="ts">
    import type { WorkspaceTab } from '@tabletop/frontend-components'
    import LayoutPreview from './LayoutPreview.svelte'
    import { LayoutNameLimit, MaxOwnLayouts, type TableLayouts } from './tableLayouts.svelte.js'
    let { layouts, tabs }: { layouts: TableLayouts; tabs: readonly WorkspaceTab[] } = $props()
    const id = $props.id()
    /** The layout chosen while a changed example is not saved. */
    let leavingFor = $state<string>()
    let renaming = $state<string>()
    let removing = $state<string>()
    function nameOf(layoutId: string) {
        return [...layouts.examples, ...layouts.own].find((entry) => entry.id === layoutId)?.name
    }
    function choose(layoutId: string) {
        renaming = undefined
        removing = undefined
        if (layoutId === layouts.active) return
        if (layouts.changed) leavingFor = layoutId
        else layouts.choose(layoutId)
    }
    function leave(save: boolean) {
        const next = leavingFor
        leavingFor = undefined
        if (save) layouts.saveOwn()
        if (next) layouts.choose(next)
    }
    function saveAsNew() {
        leavingFor = undefined
        renaming = layouts.saveOwn()
    }
    function finishRename(layoutId: string, name: string) {
        if (renaming !== layoutId) return
        renaming = undefined
        layouts.rename(layoutId, name)
    }
    function focusAndSelect(input: HTMLInputElement) {
        input.focus()
        input.select()
    }
    const full = `You have ${MaxOwnLayouts} layouts. Delete one to save another.`
</script>

{#snippet card(layoutId: string, name: string, note: string | undefined, layout: unknown)}
    <button
        class="card"
        aria-pressed={layouts.active === layoutId}
        onclick={() => choose(layoutId)}
    >
        <LayoutPreview {layout} {tabs} />
        <span class="name"
            >{name}{#if layouts.active === layoutId && layouts.changed}<span class="changed"
                    >Changed</span
                >{/if}</span
        >
        {#if note}<span class="note">{note}</span>{/if}
    </button>
{/snippet}

{#if layouts.changed}
    <div class="notice" role="status">
        {#if leavingFor}
            <p>Your changes to {layouts.activeName} aren’t saved.</p>
            <div class="buttons">
                <button
                    class="primary"
                    disabled={!layouts.canSaveOwn}
                    title={layouts.canSaveOwn ? undefined : full}
                    onclick={() => leave(true)}>Save as new</button
                >
                <button onclick={() => leave(false)}>Discard</button>
                <button onclick={() => (leavingFor = undefined)}>Stay</button>
            </div>
            <p class="detail">Then switch to {nameOf(leavingFor)}.</p>
        {:else}
            <p>You’ve changed {layouts.activeName}.</p>
            <div class="buttons">
                <button
                    class="primary"
                    disabled={!layouts.canSaveOwn}
                    title={layouts.canSaveOwn ? undefined : full}
                    onclick={saveAsNew}>Save as new</button
                >
                <button onclick={() => layouts.reset()}>Reset</button>
            </div>
        {/if}
    </div>
{/if}

<section aria-labelledby="{id}-own">
    <div class="heading">
        <h3 id="{id}-own">Yours</h3>
        {#if !layouts.changed}<button
                class="quiet"
                disabled={!layouts.canSaveOwn}
                title={layouts.canSaveOwn ? 'Save the panes as they are now' : full}
                onclick={saveAsNew}>Save current as new</button
            >{/if}
    </div>
    {#if layouts.own.length}
        <div class="cards" role="group" aria-labelledby="{id}-own">
            {#each layouts.own as entry (entry.id)}
                <div class="own">
                    {@render card(entry.id, entry.name, undefined, entry.layout)}
                    <div class="manage">
                        {#if renaming === entry.id}<input
                                value={entry.name}
                                maxlength={LayoutNameLimit}
                                aria-label={`Name of ${entry.name}`}
                                use:focusAndSelect
                                onkeydown={(event) => {
                                    if (event.key === 'Enter')
                                        finishRename(entry.id, event.currentTarget.value)
                                    if (event.key === 'Escape') {
                                        event.stopPropagation()
                                        event.preventDefault()
                                        renaming = undefined
                                    }
                                }}
                                onblur={(event) =>
                                    finishRename(entry.id, event.currentTarget.value)}
                            />{:else if removing === entry.id}<button
                                class="quiet danger"
                                onclick={() => {
                                    removing = undefined
                                    layouts.remove(entry.id)
                                }}>Delete</button
                            ><button class="quiet" onclick={() => (removing = undefined)}
                                >Keep</button
                            >{:else}<button
                                class="quiet"
                                aria-label={`Rename ${entry.name}`}
                                onclick={() => (renaming = entry.id)}>Rename</button
                            ><button
                                class="quiet"
                                aria-label={`Delete ${entry.name}`}
                                onclick={() => (removing = entry.id)}>Delete…</button
                            >{/if}
                    </div>
                </div>
            {/each}
        </div>
        <p class="scope">Yours save as you rearrange them.</p>
    {:else}<p class="scope">Rearrange the panes, then save them here.</p>{/if}
</section>

<section aria-labelledby="{id}-examples">
    <h3 id="{id}-examples">Examples</h3>
    <div class="cards" role="group" aria-labelledby="{id}-examples">
        {#each layouts.examples as entry (entry.id)}
            {@render card(entry.id, entry.name, entry.note, layouts.exampleValue(entry))}
        {/each}
    </div>
</section>

<style>
    section {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 12px 0;
        border-top: 1px solid var(--rail-border, #b8a995);
    }
    section:first-of-type {
        border-top: 0;
        padding-top: 8px;
    }
    section:last-of-type {
        padding-bottom: 0;
    }
    .heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
    }
    h3 {
        margin: 0;
        font-size: 12px;
        font-weight: 650;
        letter-spacing: 0.06em;
        text-transform: uppercase;
    }
    .scope,
    .detail {
        margin: 0;
        color: var(--rail-muted, #786550);
        font-size: 12px;
    }
    .cards {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
    }
    .own {
        display: flex;
        flex-direction: column;
        min-width: 0;
    }
    .card {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
        padding: 6px;
        border: 1px solid var(--rail-border, #b8a995);
        border-radius: 6px;
        background: transparent;
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    .card:hover {
        background: var(--rail-hover, #ffffff66);
    }
    .card[aria-pressed='true'] {
        border-color: var(--rail-focus, #9e7752);
        background: var(--rail-surface-selected, #e9e1d5);
    }
    .card :global(.preview) {
        margin-bottom: 3px;
    }
    .name {
        display: flex;
        justify-content: space-between;
        gap: 6px;
        font-weight: 650;
    }
    .changed {
        color: var(--rail-muted, #786550);
        font-size: 11px;
        font-weight: 400;
    }
    .note {
        color: var(--rail-muted, #786550);
        font-size: 11px;
        line-height: 14px;
    }
    .manage {
        display: flex;
        gap: 2px;
        min-height: 24px;
        padding-top: 2px;
    }
    .manage input {
        width: 100%;
        min-width: 0;
        padding: 1px 6px;
        border: 1px solid var(--rail-focus, #9e7752);
        border-radius: 4px;
        background: var(--rail-surface, #fff);
        color: inherit;
        font: inherit;
    }
    .quiet {
        padding: 2px 6px;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: var(--rail-muted, #786550);
        font: inherit;
        font-size: 12px;
        cursor: pointer;
    }
    .quiet:hover:enabled {
        background: var(--rail-hover, #ffffff66);
        color: inherit;
    }
    .quiet:disabled {
        opacity: 0.5;
        cursor: default;
    }
    .quiet.danger {
        color: var(--rail-negative, #b33a32);
    }
    /* In view wherever the panel is scrolled. */
    .notice {
        position: sticky;
        top: 0;
        z-index: 1;
        background: var(--rail-surface-raised, #fffaf3);
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-top: 8px;
        padding: 8px 10px;
        border: 1px solid var(--rail-focus, #9e7752);
        border-radius: 6px;
    }
    .notice p {
        margin: 0;
    }
    .buttons {
        display: flex;
        gap: 6px;
    }
    .buttons button {
        padding: 4px 10px;
        border: 1px solid var(--rail-border, #b8a995);
        border-radius: 4px;
        background: transparent;
        color: inherit;
        font: inherit;
        cursor: pointer;
    }
    .buttons button:hover:enabled {
        background: var(--rail-hover, #ffffff66);
    }
    .buttons button:disabled {
        opacity: 0.5;
        cursor: default;
    }
    .buttons .primary {
        border-color: var(--rail-focus, #9e7752);
        background: var(--rail-solid, #695540);
        color: var(--rail-solid-text, #fffaf4);
    }
    .buttons .primary:hover:enabled {
        background: var(--rail-solid, #695540);
    }
</style>
