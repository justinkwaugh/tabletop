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
    import Slip from './Slip.svelte'
    import SlipButton from './SlipButton.svelte'

    let {
        held,
        mine = false,
        ready = false,
        prisoners = []
    }: {
        held: KeptCapability
        // The slip shows its owner's private setting.
        mine?: boolean
        ready?: boolean
        prisoners?: readonly string[]
    } = $props()

    const session = getGameSession()
    const capability = $derived(held.cardId)
    const { name, kind } = $derived(CAPABILITY_CARDS[capability])
    const payable = $derived(capability === Capability.KohINoor)
    const order = $derived(
        mine && kind === CapabilityKind.Interrupt && session.takesOrders(capability) && held.awake
            ? session.orderFor(capability)
            : undefined
    )
    const waiting = $derived(!session.acting || session.choosingCards)
    const inHand = $derived(
        ready && session.power?.capability === capability && !session.power.release
    )

    function openSheet() {
        session.sheetCardId = capability
    }
</script>

<Slip
    {capability}
    awake={held.awake}
    chosen={inHand}
    receding={ready && session.choosingCards && !inHand}
>
    <button
        type="button"
        class="cover"
        aria-label="{name}, {held.awake ? 'active' : 'inactive'}"
        onclick={openSheet}
    ></button>
    <span class="name">{name}</span>
    {#each prisoners as playerId, index (index)}
        <Cube {playerId} size={15} label="Prisoner of {session.nameOf(playerId)}" />
    {/each}
    {#if ready}
        <SlipButton
            label={payable ? `Pay for ${name}` : `Use ${name}`}
            dull={waiting}
            disabled={waiting || !session.canAct}
            onpress={() => session.startPower({ capability })}
        >
            {#if payable}Pay <Rupees count={KOH_I_NOOR_COST} size={14} />{:else}Use{/if}
        </SlipButton>
    {:else if order}
        <SlipButton
            label="{name}: {ORDER_MARKS[order]}"
            dull={order === StandingOrder.None}
            onpress={openSheet}>{ORDER_MARKS[order]}</SlipButton
        >
    {:else if !held.awake}
        <span class="needs"><Requirement {capability} size={12} /></span>
    {/if}
</Slip>

<style>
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
        line-height: 1.35;
    }
    .needs {
        flex-shrink: 0;
        font-size: 11.5px;
    }
</style>
