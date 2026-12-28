<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { PHASE_NAMES } from '$lib/words/landWords.js'
    import Icon from '../ui/Icon.svelte'

    const session = getGameSession()
    const { order } = session

    const id = $props.id()
    let popover: HTMLElement | undefined = $state()

    async function call() {
        popover?.hidePopover()
        await order.call()
    }
</script>

{#if order.mayCall && session.working}
    {@const phase = PHASE_NAMES[session.working].toLowerCase()}
    <button
        type="button"
        class="rb-button opener"
        popovertarget={id}
        aria-label="Order of play"
        title="Order of play"><Icon name="order" size={21} /></button
    >
    <div bind:this={popover} {id} popover="auto" class="asks">
        <h2>Order of play</h2>
        <p>
            {#if session.gameState.playsTogether}
                Everyone plays at the same time. If it matters to you who goes first, you can ask
                for a new order of play, as long as you have not done anything in the {phase} phase.
            {:else}
                If it matters to anyone who goes first, you can ask for a new order of play now,
                before {session.getPlayerName(session.me?.playerId)} does anything in the {phase} phase.
            {/if}
        </p>
        <button type="button" class="rb-button" onclick={call}>Ask for a new order</button>
    </div>
{/if}

<style>
    .opener {
        width: 44px;
        padding: 0;
        anchor-name: --order-call;
    }

    .asks {
        position: fixed;
        inset: auto 0 70px;
        width: min(330px, calc(100vw - 20px));
        margin: 0 auto;
        padding: 13px 15px 15px;
        border: 2.5px solid var(--rb-ink);
        border-radius: 5px;
        font-size: 16px;
        line-height: 1.25;
        color: var(--rb-ink);
        background: var(--rb-paper);
    }

    @supports (position-area: top) {
        .asks {
            position-anchor: --order-call;
            position-area: top span-left;
            position-try-fallbacks: flip-block;
            inset: auto;
            margin: 9px 0;
        }
    }

    .asks::backdrop {
        background: transparent;
    }

    .asks:popover-open {
        display: grid;
        gap: 10px;
    }

    h2 {
        margin: 0;
        font-size: 18px;
        font-weight: 800;
    }

    p {
        margin: 0;
    }
</style>
