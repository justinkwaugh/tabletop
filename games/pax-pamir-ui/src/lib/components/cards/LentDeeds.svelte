<script lang="ts">
    import { SPECIAL_ACTION_NAMES, SpecialAction, WAZIRS, type Region } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActionPlate from '../pieces/ActionPlate.svelte'

    // What a Wazir can do now: with one card, where only what it can take is offered, or with any the
    // player chooses next.
    let { region, cardId, label }: { region: Region; cardId?: number; label?: string } = $props()

    const session = getGameSession()
    const choices = $derived(
        session.lentBy(region, cardId).filter(({ problem }) => cardId === undefined || !problem)
    )
    const hindrances = $derived.by(() => {
        const problems = new Set(choices.map(({ problem }) => problem))
        const [shared] = problems
        if (problems.size === 1) return shared ? [`${shared}.`] : []
        return choices.flatMap(({ action, problem }) =>
            problem ? [`${SPECIAL_ACTION_NAMES[action]}: ${problem}.`] : []
        )
    })
</script>

{#if choices.length > 0}<div class="deed">
        {#if label}<span class="label">{label}</span>{/if}
        {#each choices as { action, free, problem } (action)}
            <button
                type="button"
                class="pp-button"
                disabled={!session.canAct || problem !== undefined}
                onclick={() => session.startLent({ action, wazir: region }, cardId)}
            >
                <ActionPlate
                    {action}
                    regime={action === SpecialAction.RegimeChange
                        ? WAZIRS[region].regime
                        : undefined}
                    height={20}
                />
                {SPECIAL_ACTION_NAMES[action]}{free ? ', free' : ''}
            </button>
        {/each}
        {#each hindrances as hindrance (hindrance)}<p>{hindrance}</p>{/each}
    </div>{/if}

<style>
    .deed {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 7px;
        font-size: 14.5px;
        line-height: 1.35;
    }
    .label {
        color: var(--pp-dim);
    }
    p {
        flex-basis: 100%;
        margin: 0;
        color: var(--pp-camel);
    }
</style>
