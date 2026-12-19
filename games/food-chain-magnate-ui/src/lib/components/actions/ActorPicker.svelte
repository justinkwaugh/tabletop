<script lang="ts">
    import type { Employee } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { cardHint } from '$lib/utils/staff.js'
    import StaffCard from '../staff/StaffCard.svelte'

    // Each employee is a card of their own: two of a kind are two actions.
    let { staff, chosen }: { staff: Employee[]; chosen: Employee | undefined } = $props()

    const session = getGameSession()
</script>

<div class="cards">
    {#each staff as employee (employee.id)}
        <StaffCard
            card={employee.type}
            chosen={employee.id === chosen?.id}
            note={cardHint(employee.type)}
            disabled={!session.canAct}
            onpress={() => session.chooseActor(employee.id)}
        />
    {/each}
</div>

<style>
    .cards {
        display: flex;
        flex-wrap: wrap;
        gap: 10px 9px;
        padding-top: 3px;
        --staff-width: 68px;
    }
</style>
