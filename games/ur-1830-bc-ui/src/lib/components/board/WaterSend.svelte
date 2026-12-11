<script lang="ts">
    import { Floater } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // Sending the water from the waterwork that holds it, so the eye and hand stay on the board
    // while choosing where it goes. A small round button sits on the waterwork's own token, which
    // is never a choice, so it hides nothing that needs pressing: the water still to place while
    // the choice is incomplete, an arrow once it can be sent. Mounted outside the board's zoom,
    // in the wrapper's toolbar, so it keeps its size.
    const session = getGameSession()
    const plan = $derived(session.waterPlan)
    const shown = $derived(plan !== undefined && session.canAct && !session.updatingVisibleState)
    const left = $derived(plan ? plan.frame.amount - plan.placed : 0)
    const ready = $derived(plan !== undefined && plan.problem === undefined)
</script>

{#if shown && plan}
    {#key plan.frame.hexId}
        <Floater reference="#ur-water-send-anchor" placement="top" offset={-17} trigger="manual">
            <button
                type="button"
                class="send"
                class:ready
                disabled={!ready}
                title={ready
                    ? `Send the water (${plan.placed} of ${plan.frame.amount} placed)`
                    : plan.problem}
                aria-label={ready ? 'Send the water' : `${left} water left to place`}
                onclick={() => session.distributeWater()}
            >
                {#if ready}
                    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                        <path
                            d="M4 10h11M10 4.5 15.5 10 10 15.5"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2.6"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        ></path>
                    </svg>
                {:else}
                    {left}
                {/if}
            </button>
        </Floater>
    {/key}
{/if}

<style>
    .send {
        display: grid;
        place-items: center;
        width: 34px;
        height: 34px;
        border: 2px solid var(--ur-bitumen);
        border-radius: 50%;
        background: var(--ur-shell);
        color: var(--ur-bitumen);
        font-family: 'Ur Inter', sans-serif;
        font-size: 14px;
        font-weight: 800;
    }
    .send:disabled {
        cursor: not-allowed;
    }
    .send.ready {
        background: var(--ur-button);
        color: var(--ur-button-ink);
        cursor: pointer;
    }
</style>
