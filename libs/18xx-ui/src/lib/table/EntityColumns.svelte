<script lang="ts">
    import type { Snippet } from 'svelte'
    import { flip } from 'svelte/animate'
    import type { Company } from '@tabletop/18xx'
    import { chainSidewaysScroll } from '@tabletop/frontend-components'
    import type { EntityColumn, EntityHolders } from './entityColumns.js'
    import type { TabSettings } from './tabSettings.js'

    let {
        columns,
        settings,
        activePlayerIds,
        playerColor,
        flipDuration,
        holders,
        company,
        bank
    }: {
        columns: readonly EntityColumn[]
        settings: TabSettings['Entities']
        activePlayerIds: readonly string[]
        playerColor: (playerId: string) => string
        flipDuration: number
        holders: Snippet<[EntityHolders]>
        company: Snippet<[Company]>
        /** The bank's card, in a column of its own after the players'. */
        bank?: Snippet
    } = $props()
    const tinted = $derived(settings.tint === 'tinted')
    const playerColumns = $derived(columns.filter(({ playerIds }) => playerIds.length))
    const otherColumns = $derived(columns.filter(({ playerIds }) => !playerIds.length))
</script>

{#snippet entityColumn(column: EntityColumn)}
    {@const uncontrolled = !column.playerIds.length}
    <section
        class="entity-column"
        class:tinted={tinted && !uncontrolled}
        class:active={column.playerIds.some((id) => activePlayerIds.includes(id))}
        style:--player-color={uncontrolled ? undefined : playerColor(column.playerIds[0])}
        aria-label={uncontrolled ? 'Companies without a president' : undefined}
    >
        {#if uncontrolled}<h3 class="no-president">No president</h3>{/if}
        {#if column.playerIds.length || column.portfolioCompanyIds.length}{@render holders(
                column
            )}{/if}
        {#each column.companies as entry (entry.id)}<div
                class="company"
                animate:flip={{ duration: flipDuration }}
            >
                {@render company(entry)}
            </div>{/each}
    </section>
{/snippet}

<div
    class="entity-columns {settings.columns}"
    class:wrap={settings.rows === 'wrap'}
    aria-label="Entities"
    {@attach chainSidewaysScroll}
>
    {#each playerColumns as column (column.key)}
        {@render entityColumn(column)}
    {/each}
    {#if bank}
        <section class="entity-column">
            <div class="bank">{@render bank()}</div>
        </section>
    {/if}
    {#each otherColumns as column (column.key)}
        {@render entityColumn(column)}
    {/each}
</div>

<style>
    .entity-columns {
        --column-width: 310px;
        display: grid;
        grid-auto-flow: column;
        grid-auto-columns: var(--column-width);
        align-items: start;
        gap: 14px;
        height: 100%;
        padding: 10px;
        box-sizing: border-box;
        overflow: auto;
    }
    .entity-columns.wrap {
        grid-auto-flow: row;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
        grid-auto-rows: max-content;
    }
    .tray,
    .lane {
        --column-width: 326px;
    }
    .entity-column {
        --column-surface: color-mix(in srgb, var(--rail-text, #514538) 13%, transparent);
        --column-edge: var(--rail-border, #d2c5b7);
        --column-rule: color-mix(
            in srgb,
            var(--rail-text, #514538) 14%,
            var(--rail-border, #d2c5b7)
        );
        display: grid;
        gap: 8px;
        min-width: 0;
    }
    .entity-column.tinted {
        --column-surface: color-mix(
            in srgb,
            var(--player-color) min(60%, var(--player-tint, 15%) * 1.4),
            var(--rail-surface, #faf7f1)
        );
        --column-edge: color-mix(
            in srgb,
            var(--player-color) min(45%, var(--player-tint, 15%) * 3),
            var(--rail-border, #d2c5b7)
        );
        --column-rule: color-mix(
            in srgb,
            var(--player-color) min(60%, var(--player-tint, 15%) * 4),
            var(--rail-border, #d2c5b7)
        );
    }
    /* Lines the player cards up with the company cards under them. */
    .entity-column :global(.players) {
        padding: 0;
    }
    .bank > :global(*) {
        max-width: none;
    }
    .no-president {
        margin: 0;
        padding: 8px 10px;
        border: 1px solid var(--rail-border, #d2c5b7);
        border-radius: 8px;
        background: var(--rail-surface, #faf7f1);
        color: var(--rail-muted, #887969);
        font-size: 14px;
        font-weight: 700;
    }
    .entity-columns:not(.plain) .company > :global(*) {
        box-shadow: none;
    }

    .tray .entity-column {
        padding: 8px;
        border-radius: 12px;
        background: var(--column-surface);
    }

    .lane .entity-column,
    .joined .entity-column {
        gap: 0;
        overflow: hidden;
    }
    .lane .entity-column :global(.players),
    .joined .entity-column :global(.players) {
        gap: 0;
    }
    .lane .entity-column :global(.players > article),
    .lane .no-president,
    .joined .entity-column :global(.players > article),
    .joined .no-president {
        border-width: 0;
        border-radius: 0;
        box-shadow: none;
    }

    .lane .entity-column {
        border: 1px solid var(--column-edge);
        border-radius: 12px;
        background: var(--column-surface);
    }
    .lane .entity-column :global(.players > article),
    .lane .no-president {
        border-bottom: 1px solid var(--rail-border, #d2c5b7);
    }
    .lane .company {
        margin: 8px 8px 0;
    }
    .lane .company:last-child {
        margin-bottom: 8px;
    }
    .lane .tinted :global(header.player-tinted-header) {
        background: var(--column-surface);
    }
    .lane .active {
        border-color: var(--rail-focus, #796047);
        outline: 1px solid var(--rail-focus, #796047);
    }

    .joined .entity-column {
        border: 2px solid var(--column-rule);
        border-radius: 10px;
    }
    .joined .company,
    .joined .no-president + :global(.players),
    .joined .entity-column :global(.players > article + article) {
        border-top: 2px solid var(--column-rule);
    }
    .joined .company > :global(*),
    .lane .bank > :global(*),
    .joined .bank > :global(*) {
        border-width: 0;
        border-radius: 0;
    }
    .joined .company > :global(.tradable:hover),
    .joined .company > :global(.trading) {
        outline: 1px solid var(--rail-focus, #a87948);
        outline-offset: -1px;
    }
    .joined .tinted :global(header.player-tinted-header) {
        background: color-mix(
            in srgb,
            var(--player-color) min(60%, var(--player-tint, 15%) * 2.2),
            var(--rail-surface, #faf7f1)
        );
    }
    .joined .active {
        outline: 2px solid var(--rail-focus, #796047);
    }
</style>
