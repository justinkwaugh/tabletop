<script lang="ts">
    import {
        CAPABILITY_CARDS,
        Capability,
        CapabilityKind,
        KOH_I_NOOR_COST,
        StandingOrder,
        type KeptCapability
    } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { ORDER_MARKS } from '$lib/utils/khyberText.js'
    import Requirement from '../cards/Requirement.svelte'
    import Cube from '../pieces/Cube.svelte'
    import Rupees from '../pieces/Rupees.svelte'

    // A capability a player keeps, by its name alone: on paper once it is active, and until then
    // with what it needs.
    let {
        held,
        mine = false,
        prisoners = []
    }: { held: KeptCapability; mine?: boolean; prisoners?: readonly string[] } = $props()

    const session = getGameSession()
    const capability = $derived(held.cardId)
    const { name, kind } = $derived(CAPABILITY_CARDS[capability])
    const payable = $derived(capability === Capability.KohINoor && !held.awake)
    const usable = $derived(
        mine &&
            session.canAct &&
            !session.choosingCards &&
            (payable || (kind === CapabilityKind.Action && held.awake)) &&
            session.powerProblem({ capability }) === undefined
    )
    // Whether it asks before another player's action, once its owner says so.
    const asks = $derived(
        mine && kind === CapabilityKind.Interrupt && session.takesOrders(capability) && held.awake
    )
    const inHand = $derived(mine && session.power?.capability === capability)
</script>

<div
    class="slip"
    class:awake={held.awake}
    class:chosen={inHand}
    class:receding={session.choosingCards && !inHand}
    data-capability={capability}
>
    <button
        type="button"
        class="cover"
        aria-label="{name}, {held.awake ? 'active' : 'inactive'}"
        onclick={() => (session.sheetCardId = capability)}
    ></button>
    <span class="name">{name}</span>
    {#each prisoners as playerId, index (index)}
        <Cube {playerId} size={15} label="Prisoner of {session.nameOf(playerId)}" />
    {/each}
    {#if usable}
        <button
            type="button"
            class="use"
            aria-label={payable ? `Pay for ${name}` : `Use ${name}`}
            onclick={() => session.startPower({ capability })}
        >
            {#if payable}Pay <Rupees count={KOH_I_NOOR_COST} size={14} />{:else}Use{/if}
        </button>
    {:else if asks}
        <button
            type="button"
            class="use"
            class:off={session.orderFor(capability) === StandingOrder.None}
            onclick={() => (session.sheetCardId = capability)}
            >{ORDER_MARKS[session.orderFor(capability)]}</button
        >
    {:else if !held.awake}
        <span class="needs"><Requirement {capability} size={12} /></span>
    {/if}
</div>

<style>
    .slip {
        position: relative;
        display: flex;
        align-items: center;
        gap: 4px;
        min-width: 0;
        padding: 0 5px 0 7px;
        border-radius: 3px;
        background: var(--pp-wool-high);
        color: var(--pp-dim);
        font-size: 12.5px;
        line-height: 1;
        letter-spacing: -0.015em;
        white-space: nowrap;
    }
    .slip.awake {
        background: var(--pp-paper);
        color: var(--pp-ink);
        font-weight: 700;
    }
    .cover {
        position: absolute;
        inset: 0;
        z-index: 1;
        border-radius: 3px;
        cursor: pointer;
    }
    .cover:hover {
        background: rgb(255 255 255 / 0.14);
    }
    .name {
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .needs {
        flex-shrink: 0;
        font-size: 11.5px;
    }
    .use {
        position: relative;
        z-index: 2;
        display: inline-flex;
        flex-shrink: 0;
        align-items: center;
        gap: 4px;
        margin-right: -2px;
        padding: 4px 8px;
        border-radius: 3px;
        background: var(--pp-camel);
        color: var(--pp-camel-ink);
        font-weight: 700;
        cursor: pointer;
    }
    .use.off {
        background: var(--pp-paper-edge);
        color: var(--pp-ink);
    }
    .use::after {
        content: '';
        position: absolute;
        inset: -5px;
    }
    .chosen {
        box-shadow: 0 0 0 3px var(--pp-ivory);
    }
    .receding::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: 3px;
        background: rgb(29 22 25 / 0.5);
        pointer-events: none;
    }
</style>
