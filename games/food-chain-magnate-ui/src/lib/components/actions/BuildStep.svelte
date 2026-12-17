<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActorPicker from './ActorPicker.svelte'

    const session = getGameSession()
    const house = $derived(session.buildingHouse)
    const placed = $derived(session.spot !== undefined)
</script>

{#if session.developers.length === 0}
    <p class="fc-prompt idle">
        No one at work today can build: that takes a new business developer.
    </p>
{:else}
    {#if session.developers.length > 1 && !session.developer}
        <div class="fc-row">
            <span class="fc-label">Who</span>
            <ActorPicker staff={session.developers} chosen={session.developer} />
        </div>
    {/if}
    <div class="build">
        <span class="fc-label">New house</span>
        <span class="fc-row numbers">
            {#each session.houseNumbers as number (number)}
                <button
                    type="button"
                    class="fc-chip number"
                    class:on={house === number}
                    disabled={!session.canAct || !session.mayBuildHouse}
                    aria-pressed={house === number}
                    aria-label="House {number}"
                    onclick={() => session.chooseHouse(number)}>{number}</button
                >
            {:else}
                <span class="fc-soft">All built</span>
            {/each}
        </span>
        <button
            type="button"
            class="fc-chip garden"
            class:on={session.plantingGarden}
            disabled={!session.canAct || !session.mayPlantGarden}
            aria-pressed={session.plantingGarden}
            onclick={() => session.chooseGarden()}>Garden</button
        >
        <div class="answer">
            <p class="fc-prompt">
                {#if house === undefined && !session.plantingGarden}
                    Choose a house number to build it, or plant a garden at a house without one.
                {:else if placed}
                    {house !== undefined
                        ? `House ${house} goes here, garden and all.${session.canTurn ? ' Choose the square again to turn it.' : ''}`
                        : 'The garden goes here.'}
                {:else if house !== undefined}
                    Choose a marked square: the top-left corner of house {house}.
                    {#if session.turnable.size > 0}Choose it again to turn it.{/if}
                {:else}
                    Choose a marked square beside a house for its garden.
                {/if}
            </p>
        </div>
    </div>
{/if}

<style>
    .build {
        display: grid;
        grid-template-columns: auto auto auto 1fr;
        grid-template-areas:
            'label numbers garden .'
            'answer answer answer answer';
        align-items: center;
        gap: 8px 10px;
    }
    .fc-label {
        grid-area: label;
    }
    .numbers {
        grid-area: numbers;
        gap: 6px;
    }
    .garden {
        grid-area: garden;
    }
    .answer {
        grid-area: answer;
    }
    .fc-prompt {
        margin: 0;
    }
    .idle {
        text-align: center;
    }
    .number {
        min-width: 38px;
        border-radius: 50%;
        padding: 0;
        font-size: 17px;
    }
    @media (max-width: 639px) {
        .build {
            grid-template-columns: auto 1fr auto;
            grid-template-areas:
                'numbers numbers numbers'
                'garden . .'
                'prompt prompt prompt';
        }
        .answer {
            display: contents;
        }
        .fc-prompt {
            grid-area: prompt;
        }
        .build .fc-label {
            display: none;
        }
        .numbers {
            justify-content: space-between;
        }
        .number {
            min-width: 36px;
            min-height: 36px;
        }
    }
</style>
