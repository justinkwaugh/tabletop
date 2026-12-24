<script lang="ts">
    import { REGIME_CHANGE_COST, REGIME_NAMES, WAZIRS } from '@tabletop/pax-pamir'
    import { PressKind } from '$lib/model/selection.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Rupees from '../pieces/Rupees.svelte'
    import Panel from './Panel.svelte'
    import PayeeChoice from './PayeeChoice.svelte'
    import ToolTitle from './ToolTitle.svelte'

    const session = getGameSession()
    const wazir = $derived(session.special?.wazir)
    const regime = $derived(wazir && WAZIRS[wazir].regime)
    const blocked = $derived(session.payees.length > 0 && session.payeeId === undefined)
</script>

{#if regime}
    <Panel>
        {#snippet prompt()}<ToolTitle />{/snippet}
        {#snippet detail()}
            The regime changes from {REGIME_NAMES[session.gameState.regime]} to {REGIME_NAMES[
                regime
            ]}.
        {/snippet}
        {#if session.payees.length > 0}
            <PayeeChoice
                cardIds={session.payees}
                chosenId={session.payeeId ?? null}
                onpress={(cardId) => session.press({ kind: PressKind.Payee, cardId })}
            />
        {/if}
        {#snippet buttons()}
            <button
                type="button"
                class="pp-button"
                disabled={!session.canAct || blocked}
                onclick={() => session.sendRegimeChange()}
                >Change the regime for <Rupees count={REGIME_CHANGE_COST} size={18} /></button
            >
        {/snippet}
    </Panel>
{/if}
