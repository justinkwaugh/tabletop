<script lang="ts">
    import { Capability, EMPIRE_NAMES, GIFTS, giftProblem } from '@tabletop/pax-pamir'
    import { PressKind, latest } from '$lib/model/selection.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Cube from '../pieces/Cube.svelte'
    import Rupees from '../pieces/Rupees.svelte'
    import BadalChoice from './BadalChoice.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import Panel from './Panel.svelte'
    import PayeeChoice from './PayeeChoice.svelte'
    import Stepper from './Stepper.svelte'
    import ToolTitle from './ToolTitle.svelte'

    const session = getGameSession()
    const player = $derived(session.myState)
    const gift = $derived(session.giftInHand)
    const receiverId = $derived(
        gift === undefined ? latest(session.presses, PressKind.Player)?.playerId : undefined
    )
    const most = $derived(Math.min(session.toolRank, player?.rupees ?? 0))
    const rupees = $derived(
        Math.min(latest(session.presses, PressKind.Rupees)?.rupees ?? 1, Math.max(1, most))
    )
</script>

{#if player && session.myPlayerId}
    <Panel>
        {#snippet prompt()}<ToolTitle />{/snippet}
        {#snippet detail()}
            {#if player.loyalty}
                Each gift is worth {player.commands(Capability.KohINoor) ? 'two' : 'one'} influence in
                {EMPIRE_NAMES[player.loyalty]} until you change loyalty.
            {/if}
        {/snippet}
        <ChoiceRow label="Buy a gift for">
            {#each GIFTS as price (price)}
                {@const problem = giftProblem(session.gameState, session.myPlayerId, price)}
                <Choice
                    disabled={!session.canAct || problem !== undefined}
                    chosen={gift === price || undefined}
                    onpress={() => session.pressGift(price)}
                >
                    <Rupees count={price} size={18} />
                    {#if player.gifts.includes(price)}
                        <span class="given">bought</span>
                    {:else if problem}
                        <span class="given"
                            >{player.rupees < price
                                ? 'not enough rupees'
                                : 'too few market cards'}</span
                        >
                    {/if}
                </Choice>
            {/each}
        </ChoiceRow>
        {#if gift !== undefined}
            <PayeeChoice
                cardIds={session.payees}
                onpress={(cardId) => session.sendGift(gift, cardId)}
            />
        {/if}
        {#if most > 0}
            <ChoiceRow label="Or give rupees to">
                {#each session.seats.filter((seat) => !seat.mine) as seat (seat.playerId)}
                    <Choice
                        chosen={receiverId === seat.playerId}
                        disabled={!session.canAct}
                        onpress={() =>
                            session.press({ kind: PressKind.Player, playerId: seat.playerId })}
                    >
                        <Cube playerId={seat.playerId} />
                        {seat.name}
                    </Choice>
                {/each}
            </ChoiceRow>
        {/if}
        {#if receiverId}
            {#if player.rupees > most || session.badal.spent > 0}<BadalChoice />{/if}
            <ChoiceRow>
                {#if most > 1}
                    <Stepper
                        value={rupees}
                        least={1}
                        {most}
                        label="Rupees to give"
                        onchange={(value) =>
                            session.press({ kind: PressKind.Rupees, rupees: value })}
                    />
                {/if}
                <button
                    type="button"
                    class="pp-button"
                    disabled={!session.canAct}
                    onclick={() => session.sendRupees(receiverId, rupees)}
                    >Give {rupees} {rupees === 1 ? 'rupee' : 'rupees'}</button
                >
            </ChoiceRow>
        {/if}
    </Panel>
{/if}

<style>
    .given {
        font-weight: 400;
    }
</style>
