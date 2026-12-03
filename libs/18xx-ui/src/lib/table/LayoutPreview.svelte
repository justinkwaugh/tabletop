<script lang="ts">
    import {
        workspaceLayout,
        type WorkspacePane,
        type WorkspaceTab
    } from '@tabletop/frontend-components'
    import { openedPanes } from './tableWorkspace.js'
    let { layout, tabs }: { layout: unknown; tabs: readonly WorkspaceTab[] } = $props()
    const CardsHeight = 18
    const ChipsHeight = 8
    function showsChips(pane: WorkspacePane) {
        return !!pane.strip && pane.tabs[0] !== 'Players'
    }
    const panes = $derived(
        workspaceLayout(openedPanes(layout, tabs), (pane) =>
            showsChips(pane) ? ChipsHeight : CardsHeight
        ).panes
    )
    function label(id: string | undefined) {
        const tab = tabs.find((entry) => entry.id === id)
        return tab ? (tab.shortLabel ?? tab.label) : ''
    }
</script>

<span class="preview" aria-hidden="true">
    {#each panes as item (item.pane.id)}
        <span
            class="pane"
            class:strip={item.strip}
            style:left={`${item.x}%`}
            style:top={`calc(${item.y}% + ${item.yPx}px)`}
            style:width={`${item.width}%`}
            style:height={`calc(${item.height}% + ${item.heightPx}px)`}
            >{#if showsChips(item.pane)}<span class="chips"></span>{:else}<span class="name"
                    >{label(item.pane.tabs[0])}</span
                >{#if item.pane.tabs.length > 1}<span class="more"
                        >{'·'.repeat(Math.min(item.pane.tabs.length - 1, 7))}</span
                    >{/if}{/if}</span
        >
    {/each}
</span>

<style>
    .preview {
        position: relative;
        display: block;
        width: 100%;
        aspect-ratio: 16 / 10;
        border-radius: 3px;
        background: var(--rail-border, #b8a995);
        overflow: hidden;
    }
    .pane {
        position: absolute;
        display: flex;
        align-items: baseline;
        gap: 3px;
        box-sizing: border-box;
        padding: 2px 3px;
        border: 0.5px solid var(--rail-border, #b8a995);
        background: var(--rail-surface, #faf7f1);
        color: var(--rail-text, #5e4937);
        font-size: 7.5px;
        line-height: 10px;
        overflow: hidden;
    }
    .strip {
        padding: 2px 3px;
        background: var(--rail-surface-raised, #efe7db);
    }
    .chips {
        width: 60%;
        height: 3px;
        border-radius: 2px;
        background: var(--rail-muted, #887969);
        opacity: 0.6;
    }
    .name {
        overflow: hidden;
        text-overflow: clip;
        white-space: nowrap;
    }
    .more {
        color: var(--rail-muted, #887969);
    }
</style>
