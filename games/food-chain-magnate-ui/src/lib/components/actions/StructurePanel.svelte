<script lang="ts">
    import { CEO, isManager } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { idleTrainingText } from '$lib/utils/describe.js'
    import { groupStaff, cardName } from '$lib/utils/staff.js'
    import StaffCard from '../staff/StaffCard.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    const working = $derived(new Set(session.structure))
    const atWork = $derived(
        groupStaff(session.available.filter((employee) => working.has(employee.id)))
    )
    const beach = $derived(
        groupStaff(session.available.filter((employee) => !working.has(employee.id))).map(
            (group) => ({
                ...group,
                block: session.structureBlock(group.employees[0].id)
            })
        )
    )
    const busy = $derived(
        groupStaff(
            (session.me?.employees ?? []).filter((employee) => gameState.isBusy(employee.id))
        )
    )
    const fit = $derived(session.structureFit)
    const open = $derived(fit.slots - fit.managers - fit.staff)
    const over = $derived(session.structureExcess)
    const training = $derived(session.structureTraining)
    const managerBack = $derived(
        beach.some((group) => isManager(group.type) && group.block === undefined)
    )
    const couldFill = $derived(beach.some((group) => !group.block))
</script>

<div class="fc-panel">
    <p class="fc-prompt">
        Who works today?
        {#if session.structureCarried}Last turn’s staff start at work.{/if}
        Choose a card to send it to work or back to the beach.
    </p>
    {#if over > 0}
        <p class="fc-warn over" role="status">
            {over} more at work than there {over === 1 ? 'is a slot' : 'are slots'} for. Send {over ===
            1
                ? 'someone'
                : `${over} of them`} to the beach{managerBack
                ? ', or put a manager back to work'
                : ''}.
        </p>
    {/if}
    {#if training.trainings > training.taken}
        <p class="fc-warn over" role="status">{idleTrainingText(training)}</p>
    {/if}
    <div class="shelves">
        <section class="shelf work" style:--places={Math.min(fit.slots + 1, 13)}>
            <h3 class="fc-label">
                At work
                <span class="fc-meter" class:full={open === 0} class:over={over > 0}>
                    {fit.managers + fit.staff} of {fit.slots} slots
                </span>
                <span class="fc-meter" class:full={fit.managers >= gameState.ceoSlots}>
                    {fit.managers} of {gameState.ceoSlots} managers
                </span>
            </h3>
            <div class="cards">
                <StaffCard card={CEO} />
                {#each atWork as group (group.type)}
                    <StaffCard
                        card={group.type}
                        count={group.employees.length}
                        label="Send a {cardName(group.type)} to the beach"
                        disabled={!session.canAct}
                        onpress={() => session.removeWorker(group.type)}
                    />
                {/each}
                {#each { length: Math.min(open, 12) }, index (index)}
                    <span class="slot" aria-hidden="true"></span>
                {/each}
            </div>
        </section>
        <section class="shelf">
            <h3 class="fc-label">On the beach</h3>
            <div class="cards">
                {#each beach as group (group.type)}
                    <span title={group.block}>
                        <StaffCard
                            card={group.type}
                            count={group.employees.length}
                            dim={group.block !== undefined}
                            label="Put a {cardName(group.type)} to work"
                            disabled={!session.canAct || group.block !== undefined}
                            onpress={() => session.addWorker(group.type)}
                        />
                    </span>
                {:else}
                    <span class="fc-soft none">Nobody</span>
                {/each}
            </div>
        </section>
        {#if busy.length > 0}
            <section class="shelf">
                <h3 class="fc-label">On a campaign</h3>
                <div class="cards">
                    {#each busy as group (group.type)}
                        <StaffCard card={group.type} count={group.employees.length} dim />
                    {/each}
                </div>
            </section>
        {/if}
    </div>
    <div class="fc-row foot">
        <button
            type="button"
            class="fc-button quiet"
            disabled={!session.canAct || !couldFill}
            onclick={() => session.fillStructure()}>Auto fill</button
        >
        <button
            type="button"
            class="fc-button"
            disabled={!session.canAct || !fit.fits}
            onclick={() => session.submitStructure()}>Lock in staff</button
        >
    </div>
</div>

<style>
    .foot {
        padding-top: 9px;
        border-top: 1.5px dashed var(--fc-paper-edge);
    }
    .shelves {
        display: flex;
        flex-wrap: wrap;
        gap: 8px 30px;
    }
    .shelf {
        min-width: 0;
    }
    .shelf.work {
        flex: 0 1 auto;
        min-width: min(100%, calc(var(--places) * 71px - 9px));
    }
    h3 {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 8px;
        margin: 0 0 8px;
    }
    .over {
        margin: 0;
    }
    .cards {
        display: flex;
        flex-wrap: wrap;
        gap: 10px 9px;
        align-items: flex-start;
        min-height: 40px;
        --staff-width: 62px;
    }
    .slot {
        width: 62px;
        height: 60px;
        border: 1.5px dashed var(--fc-paper-edge);
        border-radius: 6px;
    }
    .none {
        font-size: 14px;
    }
</style>
