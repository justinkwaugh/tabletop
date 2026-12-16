<script lang="ts">
    import { WorkStep } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { borrowedHiresText, list } from '$lib/utils/describe.js'
    import AdvertiseStep from './AdvertiseStep.svelte'
    import BuildStep from './BuildStep.svelte'
    import ExpandStep from './ExpandStep.svelte'
    import HireStep from './HireStep.svelte'
    import KitchenStep from './KitchenStep.svelte'
    import TrainStep from './TrainStep.svelte'

    const session = getGameSession()
    const step = $derived(session.workStep)
    const borrowed = $derived(
        session.mustTrain.flatMap((id) => {
            const hire = session.me?.employees.find((employee) => employee.id === id)
            return hire ? [hire.type] : []
        })
    )
    const nextStepWithWork = $derived.by(() => {
        const shown = session.steps.findIndex((info) => info.current)
        if (shown < 0) return undefined
        return session.steps.slice(shown + 1).find((info) => !info.passed && info.open > 0)
    })
    type Commit = { label: string; ready: boolean; send: () => void }
    const commits = $derived.by((): Commit[] => {
        switch (step) {
            case WorkStep.Marketing:
                return [
                    {
                        label: 'Start campaign',
                        ready: session.ghost !== undefined,
                        send: () => session.startCampaign()
                    }
                ]
            case WorkStep.Houses:
                return session.developers.length > 0
                    ? [
                          {
                              label: session.plantingGarden ? 'Plant' : 'Build',
                              ready: session.spot !== undefined,
                              send: () => session.build()
                          }
                      ]
                    : []
            case WorkStep.Restaurants:
                return session.managers.length > 0
                    ? [
                          {
                              label:
                                  session.movingRestaurant !== undefined
                                      ? 'Move here'
                                      : 'Open here',
                              ready: session.spot !== undefined,
                              send: () => session.placeRestaurant()
                          }
                      ]
                    : []
            default:
                return []
        }
    })
    const skipping = $derived(session.steps.some((info) => info.current && info.open > 0))
    const closing = $derived.by(() => {
        const shown = session.steps.findIndex((info) => info.current)
        if (shown < 0 || session.steps[shown].open === 0) return []
        return session.steps
            .slice(0, shown)
            .filter((info) => !info.passed && info.open > 0)
            .filter((info) => !session.stepsLeft.includes(info.step))
            .map((info) => info.name)
    })
</script>

<div class="fc-panel">
    <div class="rail-row">
        <ol class="rail" aria-label="The working day">
            {#each session.steps as info (info.step)}
                {@const idle = !info.passed && !info.current && info.open === 0}
                <li>
                    <button
                        type="button"
                        class="stop fc-caps"
                        class:current={info.current}
                        class:passed={info.passed}
                        class:idle
                        disabled={info.passed || idle || !session.canAct}
                        aria-current={info.current ? 'step' : undefined}
                        onclick={() => session.showStep(info.step)}
                    >
                        <span class="wide">{info.name}</span>
                        <span class="narrow">{info.short}</span>
                        {#if info.open > 0}<span class="fc-count">{info.open}</span>{/if}
                    </button>
                </li>
            {/each}
        </ol>
        <button
            type="button"
            class="fc-button end"
            class:quiet={step !== undefined}
            disabled={!session.canAct}
            onclick={() => session.endTurn()}>End turn</button
        >
    </div>
    {#if borrowed.length > 0 && step !== WorkStep.Train && step !== WorkStep.Recruit}
        <p class="fc-warn owed">{borrowedHiresText(borrowed)}</p>
    {/if}
    {#if closing.length > 0}
        <p class="fc-warn owed">
            The day runs in order: acting here skips {list(closing)}.
        </p>
    {/if}
    {#if step === WorkStep.Recruit}
        <HireStep />
    {:else if step === WorkStep.Train}
        <TrainStep />
    {:else if step === WorkStep.Marketing}
        <AdvertiseStep />
    {:else if step === WorkStep.Supplies}
        <KitchenStep />
    {:else if step === WorkStep.Houses}
        <BuildStep />
    {:else if step === WorkStep.Restaurants}
        <ExpandStep />
    {:else}
        <p class="fc-prompt done">Nothing is left to do today: end your turn.</p>
    {/if}
    {#if step !== undefined}
        <div class="fc-row onward">
            {#each commits as commit (commit.label)}
                <button
                    type="button"
                    class="fc-button"
                    disabled={!session.canAct || !commit.ready}
                    onclick={commit.send}>{commit.label}</button
                >
            {/each}
            {#if nextStepWithWork}
                <button
                    type="button"
                    class="fc-button quiet"
                    disabled={!session.canAct}
                    onclick={() => session.moveOn(nextStepWithWork.step)}
                >
                    {skipping ? 'Skip to' : 'Next:'}
                    {nextStepWithWork.name}
                    <svg viewBox="0 0 8 12" class="chevron" aria-hidden="true"
                        ><path d="M1.5 1.5 6 6l-4.5 4.5"></path></svg
                    >
                </button>
            {:else}
                <span class="fc-soft">Nothing follows this step today.</span>
                <button
                    type="button"
                    class="fc-button quiet"
                    disabled={!session.canAct}
                    onclick={() => session.endTurn()}>End turn</button
                >
            {/if}
        </div>
    {/if}
</div>

<style>
    .rail-row {
        display: flex;
        align-items: stretch;
        gap: 10px;
    }
    .rail {
        display: flex;
        flex: 0 1 680px;
        min-width: 0;
        margin: 0;
        padding: 0;
        list-style: none;
        border: 2px solid var(--fc-ink);
        border-radius: 999px;
        overflow: hidden;
        background: #fdf6e3;
    }
    li {
        flex: 1 1 0;
        min-width: 0;
        display: flex;
    }
    li + li {
        border-left: 1.5px solid var(--fc-ink);
    }
    .stop {
        position: relative;
        display: flex;
        flex: 1;
        align-items: center;
        justify-content: center;
        gap: 5px;
        min-height: 34px;
        padding: 2px 4px;
        border: 0;
        background: none;
        color: var(--fc-ink);
        font-size: 14.5px;
        cursor: pointer;
    }
    .narrow {
        display: none;
    }
    .stop.current {
        background: var(--fc-mustard);
    }
    .stop.idle {
        color: var(--fc-ink-soft);
        cursor: default;
    }
    .stop.passed {
        background: var(--fc-paper-deep);
        color: var(--fc-ink-soft);
        text-decoration: line-through;
        cursor: default;
    }
    .stop .fc-count {
        min-width: 17px;
        height: 17px;
        padding: 0 4px;
        font-size: 12px;
    }
    .end {
        flex-shrink: 0;
        min-height: 34px;
    }
    .owed,
    .done {
        margin: 0;
    }
    .onward {
        padding-top: 8px;
        border-top: 1.5px dashed var(--fc-paper-edge);
    }
    .onward .fc-button.quiet {
        min-height: 34px;
        font-size: 14.5px;
    }
    .onward .fc-soft {
        font-size: 13.5px;
    }
    .chevron {
        width: 7px;
        height: 11px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.2;
        stroke-linecap: round;
        stroke-linejoin: round;
    }
    .done {
        text-align: center;
    }
    @media (max-width: 639px) {
        .rail-row {
            gap: 6px;
        }
        li {
            flex: 1 1 auto;
        }
        .stop {
            flex-direction: column;
            gap: 0;
            min-height: 40px;
            padding: 2px 5px;
            font-size: 12px;
            letter-spacing: 0.01em;
        }
        .wide {
            display: none;
        }
        .narrow {
            display: inline;
        }
        .stop .fc-count {
            min-width: 15px;
            height: 15px;
            font-size: 11px;
        }
        .end {
            width: 54px;
            min-height: 40px;
            padding: 2px 6px;
            font-size: 13.5px;
            line-height: 1.05;
        }
    }
</style>
