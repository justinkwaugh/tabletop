<script lang="ts">
    import {
        SPECIAL_ACTION_NAMES,
        SpecialAction,
        WAZIRS,
        isFree,
        wazirName
    } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActionPlate from '../pieces/ActionPlate.svelte'
    import CardName from '../story/CardName.svelte'

    // The special action in hand and the card it comes from.
    const session = getGameSession()
    const special = $derived(session.special)
</script>

{#if special}
    <span class="tool">
        <ActionPlate
            action={special.action}
            regime={special.wazir && special.action === SpecialAction.RegimeChange
                ? WAZIRS[special.wazir].regime
                : undefined}
            height={24}
        />
        <b>{SPECIAL_ACTION_NAMES[special.action]}</b>
        <span class="card"
            ><CardName cardId={special.cardId} live />{#if special.wazir}
                {' '}and the {wazirName(special.wazir)}{/if}</span
        >
        {#if isFree(session.gameState, special.action)}<span class="free">free now</span>{/if}
    </span>
{/if}

<style>
    .tool {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 3px 8px;
    }
    .card {
        font-size: 15px;
        color: var(--pp-dim);
    }
    .free {
        font-size: 14px;
        color: var(--pp-camel);
    }
</style>
