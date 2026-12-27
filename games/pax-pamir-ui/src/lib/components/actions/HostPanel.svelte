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
    import Panel from './Panel.svelte'

    // A Wazir's action is in hand, and one of the player's cards has to take it.
    const session = getGameSession()
    const lent = $derived(session.lent)
    const counts = $derived(lent?.action !== SpecialAction.RegimeChange)
</script>

{#if lent}
    <Panel>
        {#snippet prompt()}
            <span class="tool">
                <ActionPlate
                    action={lent.action}
                    regime={counts ? undefined : WAZIRS[lent.wazir].regime}
                    height={24}
                />
                <b>{SPECIAL_ACTION_NAMES[lent.action]}</b>
                <span class="wazir">{wazirName(lent.wazir)}</span>
                {#if isFree(session.gameState, lent.action)}<span class="free">free now</span>{/if}
            </span>
        {/snippet}
        {#snippet detail()}
            Choose the card that takes the action. It cannot act again this turn.
            {#if counts}Its stars set how much the action can do.{/if}
        {/snippet}
    </Panel>
{/if}

<style>
    .tool {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 3px 8px;
    }
    .wazir {
        font-size: 15px;
        color: var(--pp-dim);
    }
    .free {
        font-size: 14px;
        color: var(--pp-camel);
    }
</style>
