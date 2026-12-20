<script lang="ts">
    import { KINGDOMS, MachineState, NATIONS } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { describeAction } from '$lib/utils/describe.js'
    import AutopassControl from './AutopassControl.svelte'
    import NationDivision from './NationDivision.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    // The latest thing that happened, as the history writes it.
    const last = $derived.by(() => {
        const actions = session.actions.toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0))
        for (let index = actions.length - 1; index >= 0; index--) {
            const text = describeAction(actions[index], (playerId) => session.nameOf(playerId))
            if (text) return text
        }
        return undefined
    })

    const waitingFor = $derived.by(() => {
        const names = gameState.activePlayerIds.map((playerId) => session.nameOf(playerId))
        if (names.length === 0) return undefined
        const who = names.join(', ')
        const auction = session.nationAuction
        const treaty = session.treatyNationId
        const kingdomId = session.turnKingdomId
        switch (gameState.machineState) {
            case MachineState.DividingNations:
                return treaty
                    ? `${who} may take ${NATIONS[treaty].name} or offer on a later nation`
                    : `Waiting for ${who}`
            case MachineState.NationAuction:
                return auction
                    ? `${who} bids for ${NATIONS[auction.nationId].name}`
                    : `Waiting for ${who}`
            case MachineState.StateTurn:
                return kingdomId
                    ? `${who} rules ${KINGDOMS[kingdomId].name} this turn`
                    : `Waiting for ${who}`
            case MachineState.AnsweringRequest:
                return `Waiting for ${who} to answer`
            case MachineState.DistributingWater:
                return `${who} directs the water`
            case MachineState.ChoosingHarvestUse:
                return `${who} decides on the harvest`
            case MachineState.EriduDigging:
                return `${who} directs Eridu’s diggers`
            case MachineState.BarahshumWindow:
                return `${who} may dissolve Barahshum`
            default:
                return `Waiting for ${who}`
        }
    })
</script>

<div class="waiting">
    {#if last}<p class="last">{last}</p>{/if}
    {#if waitingFor}<p class="who">{waitingFor}</p>{/if}
</div>
{#if session.showsAutopass}
    <div class="watching">
        <AutopassControl />
    </div>
{/if}
{#if session.dividingNations}
    <div class="watching">
        <NationDivision />
    </div>
{/if}

<style>
    .waiting {
        padding: 8px 14px 10px;
        text-align: center;
        color: var(--ur-bitumen);
    }
    p {
        margin: 0;
    }
    .watching {
        padding: 0 14px 12px;
        color: var(--ur-bitumen);
        font-size: 15px;
    }
    .last {
        font-size: 14px;
        padding-bottom: 4px;
        border-bottom: 1px solid color-mix(in srgb, var(--ur-bitumen) 25%, transparent);
    }
    .who {
        padding-top: 5px;
        font-size: 15px;
        font-weight: 600;
    }
    @media (max-width: 639px) {
        .watching {
            padding: 0 10px 8px;
            font-size: 14px;
        }
    }
</style>
