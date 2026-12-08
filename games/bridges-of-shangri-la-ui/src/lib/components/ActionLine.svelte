<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte'
    import type { ActionDescription } from '$lib/utils/describeAction.js'
    import MigrationLine from './MigrationLine.svelte'
    import ScholarIcon from './ScholarIcon.svelte'

    let { line, wide = false }: { line: ActionDescription; wide?: boolean } = $props()

    const session = getGameSession()
</script>

{#if line.kind === 'migration'}
    <MigrationLine action={line.action} {wide} />
{:else}
    <div class="line">
        {#if line.icon}
            <span class="icon">
                <ScholarIcon
                    discipline={line.icon.discipline}
                    tone={session.toneOf(line.icon.playerId)}
                    shows={line.icon.count === 2 ? 'stack' : 'master'}
                    size={26}
                />
            </span>
        {/if}
        <span>{line.note ? `${line.text}: ${line.note}` : line.text}</span>
    </div>
{/if}

<style>
    .line {
        display: flex;
        align-items: center;
        gap: 8px;
        font:
            500 17px/1.2 'Bridges Body',
            system-ui,
            sans-serif;
        text-align: left;
    }

    .icon {
        display: flex;
        flex: none;
        justify-content: center;
        width: 32px;
    }
</style>
