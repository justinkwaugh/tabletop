<script lang="ts">
    import type { GameAction } from '@tabletop/common'
    import { harvestTable, type HarvestTable } from '$lib/utils/historyRows.js'
    import Spl from './Spl.svelte'
    import StateChip from './StateChip.svelte'
    import ToMap from './ToMap.svelte'
    import Who from './Who.svelte'

    // The harvest of a rainy season as one table: what the landowners earned, then each state's
    // harvest beside where it went, the treasury or each player's share.
    // `onmap` makes the whole table a press that opens the map, with the land it paid for.
    let {
        actions,
        shownId,
        onmap
    }: { actions: GameAction[]; shownId?: string; onmap?: () => void } = $props()

    // Every harvest records its payments; the table is drawn from them alone.
    const table = $derived(harvestTable(actions))
</script>

{#snippet drawn({ owners, rows }: HarvestTable)}
    <span class="title"
        >Harvest{#if onmap}<ToMap />{/if}</span
    >
    {#if rows.length === 0 && owners.length === 0}
        <span class="none">Nothing was irrigated</span>
    {/if}
    {#if owners.length > 0}
        <div class="row">
            <span class="label">Landowners</span>
            <span class="payees">
                {#each owners as owner (owner.playerId)}
                    <span class="payee"
                        ><Who playerId={owner.playerId} bare /><Spl amount={owner.amount} /></span
                    >
                {/each}
            </span>
        </div>
    {/if}
    {#each rows as row (row.kingdomId)}
        <div class="row" class:shown={row.actionId !== undefined && row.actionId === shownId}>
            <span class="label"
                ><StateChip kingdomId={row.kingdomId} /> <Spl amount={row.amount} /></span
            >
            <span class="payees">
                {#if !row.use}
                    <span class="none">not yet used</span>
                {:else if row.use.store}
                    <span class="to"
                        >to the treasury{row.use.removed ? ', a waterwork removed' : ''}</span
                    >
                {:else}
                    {#each row.use.shares as share (share.playerId)}
                        <span class="payee"
                            ><Who playerId={share.playerId} bare /><Spl
                                amount={share.amount}
                            /></span
                        >
                    {/each}
                    {#if row.use.toTreasury > 0}
                        <span class="payee to">treasury <Spl amount={row.use.toTreasury} /></span>
                    {/if}
                {/if}
            </span>
        </div>
    {/each}
{/snippet}

{#if !table}
    <!-- A harvest recorded without its payments has nothing to draw. -->
{:else if onmap}
    <div
        class="harvest mapped"
        class:shown={table.collectId === shownId}
        role="button"
        tabindex="0"
        title="Show the map after the harvest"
        onclick={onmap}
        onkeydown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onmap()
            }
        }}
    >
        {@render drawn(table)}
    </div>
{:else}
    <div class="harvest" class:shown={table.collectId === shownId}>{@render drawn(table)}</div>
{/if}

<style>
    .harvest {
        display: grid;
        grid-template-columns: max-content 1fr;
        align-items: baseline;
        column-gap: 10px;
        row-gap: 3px;
        padding: 4px 6px 5px;
        border-radius: 5px;
        background: color-mix(in srgb, #fbf4e6 70%, transparent);
        box-shadow: 0 0 0 1px rgba(28, 18, 12, 0.25);
    }
    .title,
    .harvest > .none {
        grid-column: 1 / -1;
    }
    .title {
        font-family: 'Ur Cinzel', serif;
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.04em;
    }
    /* Each row's label and payees fall into the table's two columns. */
    .row {
        display: contents;
    }
    .label {
        font-size: 12px;
        font-weight: 600;
        line-height: 21px;
        white-space: nowrap;
    }
    .payees {
        line-height: 21px;
    }
    .payee {
        margin-right: 6px;
        white-space: nowrap;
    }
    .to,
    .none {
        color: color-mix(in srgb, var(--ur-bitumen) 75%, transparent);
        font-size: 12px;
        font-style: italic;
    }
    .shown {
        outline: 2px solid var(--ur-bitumen);
    }
    .mapped {
        cursor: pointer;
    }
    .mapped:hover {
        background: color-mix(in srgb, #fbf4e6 70%, var(--ur-clay) 30%);
    }
</style>
