<script lang="ts">
    import type { BeginJourney } from '@tabletop/bridges-of-shangri-la'
    import { getGameSession } from '$lib/model/sessionContext.svelte'
    import {
        arrivedScholars,
        eliminatedScholars,
        peaceNote,
        returnedScholars,
        strongerVillage,
        type MigratedScholar
    } from '$lib/utils/migrationDetails.js'
    import { plural } from '$lib/utils/names.js'
    import MigrationMap from './MigrationMap.svelte'
    import ScholarIcon from './ScholarIcon.svelte'

    let { action, wide = false }: { action: BeginJourney; wide?: boolean } = $props()

    const session = getGameSession()
    const migration = $derived(action.metadata)
    const arrived = $derived(migration ? arrivedScholars(migration) : [])
    const eliminated = $derived(migration ? eliminatedScholars(migration) : [])
    const returned = $derived(migration ? returnedScholars(migration) : [])
    const peace = $derived(migration && peaceNote(migration, action.from))
</script>

{#snippet scholars(label: string, list: MigratedScholar[])}
    {#if list.length > 0}
        <div class="row">
            <span class="label">{label}</span>
            <span class="tokens">
                {#each list as scholar (`${scholar.discipline}-${scholar.playerId}-${scholar.shows}`)}
                    <ScholarIcon
                        discipline={scholar.discipline}
                        tone={session.toneOf(scholar.playerId)}
                        shows={scholar.shows}
                        size={25}
                    />
                {/each}
            </span>
        </div>
    {/if}
{/snippet}

<div class="migration" class:wide>
    <div class="summary">
        <MigrationMap
            from={action.from}
            to={action.to}
            color={session.colors.getPlayerUiColor(action.playerId)}
            size={62}
        />
        <div class="facts">
            {#if migration}
                <span>migrated {plural(migration.migrants.length, 'student')}</span>
                <span class="strengths">
                    <span class="strength" class:stronger={migration.originStronger}
                        >{migration.origin.scholars}</span
                    >
                    to
                    <span class="strength" class:stronger={!migration.originStronger}
                        >{migration.destination.scholars}</span
                    >
                </span>
                <span class="verdict">{strongerVillage(migration)}</span>
            {:else}
                <span>migrated students</span>
            {/if}
        </div>
    </div>
    {#if migration}
        <div class="outcome">
            {@render scholars('Arrived', arrived)}
            {@render scholars('Eliminated', eliminated)}
            {@render scholars('Returned', returned)}
            {#if peace}<div class="peace">{peace}</div>{/if}
        </div>
    {/if}
</div>

<style>
    .migration {
        display: flex;
        flex-direction: column;
        gap: 6px;
        font:
            500 17px/1.2 'Bridges Body',
            system-ui,
            sans-serif;
        text-align: left;
    }

    .migration.wide {
        flex-flow: row wrap;
        gap: 6px 22px;
        align-items: center;
        justify-content: center;
    }

    .summary {
        display: flex;
        gap: 10px;
        align-items: center;
    }

    .facts {
        display: flex;
        flex-direction: column;
        gap: 3px;
    }

    .strengths {
        display: flex;
        gap: 6px;
        align-items: center;
    }

    .strength {
        min-width: 24px;
        padding: 0 5px;
        border: 2px solid #1b1712;
        border-radius: 5px;
        background: #b81f2b;
        color: #ffffff;
        font-weight: 700;
        line-height: 1.15;
        text-align: center;
    }

    .strength.stronger {
        background: #1f7a3d;
    }

    .verdict,
    .peace {
        font-size: 15px;
    }

    .outcome {
        display: flex;
        flex-direction: column;
        gap: 4px;
    }

    .row {
        display: flex;
        gap: 8px;
        align-items: center;
    }

    .label {
        flex: none;
        width: 76px;
        font-size: 15px;
    }

    .tokens {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 3px;
    }
</style>
