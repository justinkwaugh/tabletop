<script lang="ts">
    import type { EmployeeType } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { TrainingStep } from '$lib/utils/history.js'
    import type { CardCount } from '$lib/utils/staff.js'
    import StaffCard from '../staff/StaffCard.svelte'

    let { cards = [], steps = [] }: { cards?: CardCount[]; steps?: TrainingStep[] } = $props()

    const session = getGameSession()
</script>

{#snippet card(type: EmployeeType, count = 1)}
    <StaffCard card={type} {count} asPrinted onpress={() => (session.shownCard = type)} />
{/snippet}

<span class="cards">
    {#each cards as group (group.type)}
        {@render card(group.type, group.count)}
    {/each}
    {#each steps as step, index (index)}
        <span class="step">
            {#if step.from}{@render card(step.from)}<span class="into" aria-hidden="true">›</span
                >{/if}{@render card(step.to)}
        </span>
    {/each}
</span>

<style>
    .cards {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px 4px;
        padding: 2px 0;
        overflow-wrap: normal;
        --staff-width: 46px;
        --staff-name-height: 22px;
        --staff-name-size: 9.5px;
    }
    .step {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        margin-right: 6px;
    }
    .into {
        font-size: 18px;
        font-weight: 700;
        line-height: 1;
    }
</style>
