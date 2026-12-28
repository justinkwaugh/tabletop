<script lang="ts">
    import { MachineState } from '@tabletop/antiquity'
    import { darkSkullArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { brief = false }: { brief?: boolean } = $props()

    const session = getGameSession()

    const steps = $derived([
        { name: 'Cities', states: [MachineState.BuildingCities] },
        { name: 'Countryside', states: [MachineState.WorkingCountryside] },
        { name: 'Storing', states: [MachineState.StoringGoods] },
        { name: 'Exploring', states: [MachineState.Exploring] },
        ...(session.introductory
            ? []
            : [
                  { name: 'Famine', states: [MachineState.BuryingFamine] },
                  { name: 'Pollution', states: [MachineState.Polluting] }
              ])
    ])
    const round = $derived(session.gameState.round())
    const current = $derived(steps.find(({ states }) => states.includes(session.machineState)))
</script>

{#if round > 0}
    <div class="track" class:brief>
        <span class="round">Round {round}</span>
        {#if !session.introductory}
            <span class="famine" title="The famine every player will suffer this round"
                ><img src={darkSkullArt} alt="" />Famine {session.gameState.famine}</span
            >
        {/if}
        {#if brief}
            {#if current}<span class="step now">{current.name}</span>{/if}
        {:else}
            <ol>
                {#each steps as step (step.name)}
                    <li class="step" class:now={step === current}>{step.name}</li>
                {/each}
            </ol>
        {/if}
    </div>
{/if}

<style>
    .track {
        display: flex;
        align-items: baseline;
        gap: 18px;
        min-width: 0;
        font-size: 16px;
        white-space: nowrap;
    }

    ol {
        display: flex;
        gap: 14px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .round {
        font-weight: 700;
    }

    .famine {
        display: inline-flex;
        align-items: baseline;
        gap: 4px;
        font-weight: 700;
    }

    .famine img {
        align-self: center;
        width: 20px;
        height: 20px;
    }

    .step {
        color: var(--aq-ink-quiet);
    }

    .step.now {
        font-weight: 700;
        color: var(--aq-ink);
        text-decoration: underline;
        text-decoration-thickness: 2.5px;
        text-underline-offset: 5px;
    }

    @container game (width < 960px) {
        .step:not(.now) {
            display: none;
        }
    }

    /* One line high: the phase, the last on it, wraps out of sight whole where there is no room. */
    .brief {
        flex: none;
        flex-wrap: wrap;
        gap: 7px;
        max-width: 100%;
        height: 20px;
        overflow: hidden;
        font-size: 14px;
        line-height: 20px;
    }

    .brief .famine img {
        width: 15px;
        height: 15px;
    }

    .brief .now {
        font-weight: 500;
        text-decoration: none;
    }
</style>
