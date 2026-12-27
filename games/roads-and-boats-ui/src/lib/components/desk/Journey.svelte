<script lang="ts">
    import { Good, type Fare } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { goodName } from '$lib/words/goodWords.js'
    import { holderName } from '$lib/words/landWords.js'
    import Fleet from '../ui/Fleet.svelte'
    import GoodTile from '../ui/GoodTile.svelte'
    import Holder from '../ui/Holder.svelte'
    import Segments from '../ui/Segments.svelte'
    import Stepper from '../ui/Stepper.svelte'

    // How the transporter in hand goes: with what geese, by train, aboard a boat.
    const session = getGameSession()
    const { movement, cargo } = session

    const { min, max } = $derived(movement.geeseRange)
    const drops = $derived(movement.toDrop.map(({ good }) => good))

    const fareName = (fare: Fare) =>
        `${goodName(fare.good)}, from ${holderName(session.gameState, fare.from).toLowerCase()}`
</script>

{#if movement.canGoOn && cargo.hand}
    {@const steps = movement.stepsLeft(cargo.hand)}
    <button type="button" class="rb-button" onclick={() => cargo.goOn()}
        >Go on, {steps} {steps === 1 ? 'step' : 'steps'}</button
    >
{/if}
{#each movement.carriers as carrier (carrier.id)}
    <button type="button" class="rb-button" onclick={() => movement.board(carrier)}
        >Go aboard <Fleet
            kind={carrier.kind}
            fill={session.colorOf(carrier.playerId)}
            width={34}
        /></button
    >
{/each}
{#if max > 0}
    <Stepper
        label={min > 0 ? 'Geese that must follow' : 'Geese that follow'}
        value={movement.geese}
        {min}
        {max}
        onchange={(geese) => movement.lead(geese)}
        ><GoodTile good={Good.Goose} size={26} flat /></Stepper
    >
{/if}
{#if movement.canTakeTrain}
    <button
        type="button"
        class="rb-button"
        aria-pressed={movement.byTrain}
        onclick={() => movement.toggleTrain()}>By train</button
    >
    {#if movement.byTrain}
        <Segments
            label="Fare"
            options={movement.fares}
            chosen={movement.fare}
            name={fareName}
            onchoose={(fare) => movement.payFare(fare)}
        >
            {#snippet children(fare)}<GoodTile good={fare.good} size={28} flat /><Holder
                    holder={fare.from}
                    width={28}
                />{/snippet}
        </Segments>
    {/if}
{/if}
{#if movement.isPlane && drops.length > 0}
    <Segments
        label="Drop"
        options={drops}
        chosen={movement.dropping}
        name={(good) => `Drop ${goodName(good)} on the way`}
        onchoose={(good) => movement.chooseDrop(good)}
    >
        {#snippet children(good)}<GoodTile
                {good}
                count={movement.toDrop.find((amount) => amount.good === good)?.count}
                size={28}
                flat
            />{/snippet}
    </Segments>
{/if}

<style>
    button {
        min-height: 44px;
    }
</style>
