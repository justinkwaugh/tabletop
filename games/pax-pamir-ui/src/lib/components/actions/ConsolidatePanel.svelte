<script lang="ts">
    import {
        CONSOLIDATE_COST_PER_UNIT,
        PieceKind,
        REGION_NAMES,
        UnitKind
    } from '@tabletop/pax-pamir'
    import type { ConsolidatePlan } from '$lib/model/plans.js'
    import { PressKind } from '$lib/model/selection.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Piece from '../pieces/Piece.svelte'
    import Rupees from '../pieces/Rupees.svelte'
    import BadalChoice from './BadalChoice.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import Panel from './Panel.svelte'
    import PayeeChoice from './PayeeChoice.svelte'
    import ToolTitle from './ToolTitle.svelte'

    const session = getGameSession()
    const plan = $derived(session.consolidation)
    const count = $derived(plan?.units.length ?? 0)
    const blocked = $derived(
        plan === undefined || count === 0 || (plan.payees.length > 0 && plan.payeeId === undefined)
    )
    const roads = $derived(plan?.places.some(({ unit }) => unit.kind === PieceKind.Road))
    const watched = $derived(plan?.places.some(({ unit }) => unit.kind === PieceKind.Spy))
    const KINDS = {
        [PieceKind.Army]: UnitKind.Army,
        [PieceKind.Tribe]: UnitKind.Tribe
    }
</script>

{#snippet units(plan: ConsolidatePlan)}
    <ChoiceRow label="In {REGION_NAMES[plan.region]}">
        {#each plan.places as { unit, bought } (JSON.stringify(unit))}
            {#if unit.kind === PieceKind.Tribe || unit.kind === PieceKind.Army}
                <Choice
                    disabled={!session.canAct || plan.problem !== undefined}
                    chosen={bought > 0 || undefined}
                    onpress={() => session.buyUnit(unit)}
                >
                    <Piece
                        unit={KINDS[unit.kind]}
                        playerId={session.myPlayerId}
                        empire={unit.kind === PieceKind.Tribe
                            ? undefined
                            : session.myState?.loyalty}
                        size={18}
                    />
                    {unit.kind === PieceKind.Army ? 'Army' : 'Tribe'}
                    {#if bought > 0}<span class="bought">×{bought}</span>{/if}
                </Choice>
            {/if}
        {/each}
    </ChoiceRow>
{/snippet}

{#if plan}
    <Panel>
        {#snippet prompt()}<ToolTitle />{/snippet}
        {#snippet detail()}
            {#if plan.problem && count > 0}
                {plan.problem}.
            {:else}
                Buy up to {plan.left}
                {count > 0 ? 'more' : ''}
                {plan.left === 1 ? 'unit' : 'units'} for {CONSOLIDATE_COST_PER_UNIT} rupees each.
                {#if roads}Press a marked connection to build a road.{/if}
                {#if watched}Press a marked card to put a spy on it.{/if}
            {/if}
        {/snippet}
        <BadalChoice />
        {@render units(plan)}
        {#if plan.payees.length > 0}
            <PayeeChoice
                cardIds={plan.payees}
                chosenId={plan.payeeId ?? null}
                onpress={(cardId) => session.press({ kind: PressKind.Payee, cardId })}
            />
        {/if}
        {#snippet buttons()}
            <button
                type="button"
                class="pp-button"
                disabled={!session.canAct || blocked}
                onclick={() => session.sendConsolidation()}
            >
                {#if count === 0}Buy units{:else}Buy {count}
                    {count === 1 ? 'unit' : 'units'} for <Rupees count={plan.cost} size={18} />{/if}
            </button>
        {/snippet}
    </Panel>
{/if}

<style>
    .bought {
        font-variant-numeric: lining-nums;
    }
</style>
