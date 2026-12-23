<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { cardHint, cardName, groupStaff } from '$lib/utils/staff.js'
    import StaffCard from '../staff/StaffCard.svelte'
    import CoffeeShopPrompt from './CoffeeShopPrompt.svelte'

    const session = getGameSession()
    const left = $derived(session.trainingsLeft)
    const owed = $derived(new Set(session.mustTrain))
    const shops = $derived(
        session.coffeeShop && !session.coffeeShop.errand ? session.coffeeShop.due : 0
    )

    // Someone at work is trained in place, which is another choice than a colleague on the beach.
    const groups = $derived(
        [false, true].flatMap((atWork) =>
            groupStaff(
                session.trainees.filter(
                    (employee) => (session.me?.isWorking(employee.id) ?? false) === atWork
                )
            ).map((group) => {
                const first =
                    group.employees.find((employee) => owed.has(employee.id)) ?? group.employees[0]
                return {
                    ...group,
                    key: `${group.type}/${atWork}`,
                    atWork,
                    first,
                    owed: group.employees.filter((employee) => owed.has(employee.id)).length,
                    chosen: group.employees.some((employee) => employee.id === session.trainee?.id)
                }
            })
        )
    )
</script>

{#if groups.length > 0 || shops === 0}
    <p class="fc-prompt">
        {#if groups.length === 0}
            Nobody can be trained.
        {:else if !session.trainee}
            Choose who to train — {left} {left === 1 ? 'training' : 'trainings'} left today.
        {:else}
            Choose what the {cardName(session.trainee.type)} becomes.
        {/if}
    </p>
    <div class="lesson">
        <div class="cards">
            {#each groups as group (group.key)}
                <StaffCard
                    card={group.type}
                    count={group.employees.length}
                    chosen={group.chosen}
                    note={group.owed > 0 ? 'Train today' : group.atWork ? 'At work' : undefined}
                    disabled={!session.canAct}
                    onpress={() => session.chooseTrainee(group.first.id)}
                />
            {/each}
        </div>
        {#if session.trainee}
            <svg class="arrow" viewBox="0 0 28 20" aria-hidden="true">
                <path d="M2 10h21M16 3l8 7-8 7"></path>
            </svg>
            <div class="cards">
                {#each session.trainingTargets as target (target.to)}
                    {@const cost =
                        target.steps.length > 1 ? `${target.steps.length} trainings` : undefined}
                    {@const does = cardHint(target.to)}
                    <span title={target.problem}>
                        <StaffCard
                            card={target.to}
                            note={does || cost}
                            caution={does ? cost : undefined}
                            dim={target.problem !== undefined}
                            disabled={!session.canAct || target.problem !== undefined}
                            label="Train into {cardName(target.to)}"
                            onpress={() => session.train(target)}
                        />
                    </span>
                {/each}
            </div>
        {/if}
    </div>
{/if}
{#if shops > 0}
    <div class="shops" class:after={groups.length > 0}>
        <p class="fc-prompt">
            <span class="fc-label">Coffee</span>
            The barista’s training opens {shops === 1 ? 'a coffee shop' : `${shops} coffee shops`}:
            place
            {shops === 1 ? 'it' : 'them'} before the day moves on.
        </p>
        {#if !session.trainee}
            <CoffeeShopPrompt />
        {/if}
    </div>
{/if}

<style>
    .shops {
        display: flex;
        flex-direction: column;
        gap: 4px;
    }
    .shops.after {
        padding-top: 8px;
        border-top: 1.5px dashed var(--fc-paper-edge);
    }
    .fc-prompt {
        margin: 0;
    }
    .lesson {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px 12px;
    }
    .cards {
        display: flex;
        flex-wrap: wrap;
        gap: 10px 9px;
        padding-top: 3px;
        --staff-width: 68px;
    }
    .arrow {
        width: 28px;
        height: 20px;
        flex-shrink: 0;
        fill: none;
        stroke: var(--fc-ink);
        stroke-width: 3;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
</style>
