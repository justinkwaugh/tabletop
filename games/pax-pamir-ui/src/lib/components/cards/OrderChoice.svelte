<script lang="ts">
    import { ORDERS_FOR, type Capability } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { ORDER_NAMES, ORDER_QUESTIONS } from '$lib/utils/khyberText.js'
    import Choice from '../actions/Choice.svelte'

    // What a capability does by itself, which its owner can change in anybody's turn.
    let { capability }: { capability: Capability } = $props()

    const session = getGameSession()
    const given = $derived(session.orderFor(capability))
</script>

<div class="order" role="group" aria-label={ORDER_QUESTIONS.get(capability)}>
    <span class="question">{ORDER_QUESTIONS.get(capability)}</span>
    {#each ORDERS_FOR.get(capability) ?? [] as order (order)}
        <Choice
            chosen={given === order}
            disabled={!session.mayOrder}
            onpress={() => session.giveOrder(capability, order)}>{ORDER_NAMES[order]}</Choice
        >
    {/each}
    <span class="note">Change it in any player’s turn. Nobody else sees it.</span>
</div>

<style>
    .order {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 7px;
    }
    .question {
        flex-basis: 100%;
        font-weight: 700;
        margin-top: 5px;
    }
    .note {
        flex-basis: 100%;
        color: var(--pp-dim);
        font-size: 14px;
    }
</style>
