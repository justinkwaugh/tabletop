<script lang="ts">
    import {
        Good,
        TRANSPORTER_NAMES,
        TransporterKind,
        countIn,
        isCaravan,
        isOpenSea,
        tileOf,
        type Fare
    } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { goodName } from '$lib/words/goodWords.js'
    import { holderName } from '$lib/words/landWords.js'
    import Fleet from '../ui/Fleet.svelte'
    import GoodTile from '../ui/GoodTile.svelte'
    import Holder from '../ui/Holder.svelte'
    import Pile from '../ui/Pile.svelte'
    import Segments from '../ui/Segments.svelte'
    import Stepper from '../ui/Stepper.svelte'
    import ShowPlan from './ShowPlan.svelte'
    import Sign from './Sign.svelte'

    const session = getGameSession()
    const { movement, cargo } = session

    const { min, max } = $derived(movement.geeseRange)
    const isPlane = $derived(cargo.hand?.kind === TransporterKind.Plane)

    const geeseSwim = $derived.by(() => {
        const { gameState, land } = session
        const { hand } = cargo
        if (!hand || movement.isFlying || land.isRiver(hand.place)) return false
        const goods = [...hand.cargo, ...gameState.goodsOn(tileOf(hand.place))]
        return countIn(goods, Good.Goose) > 0 && isOpenSea(gameState, hand.place, land)
    })

    const fareName = (fare: Fare) =>
        `${goodName(fare.good)}, from ${holderName(session.gameState, fare.from)}`
</script>

{#if movement.canGoOn && cargo.hand}
    {@const steps = movement.stepsLeft(cargo.hand)}
    <button type="button" class="rb-button" onclick={() => cargo.goOn()}
        >Go on, {steps} {steps === 1 ? 'step' : 'steps'} left</button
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
{#if max > 0 && cargo.hand && movement.canGo(cargo.hand)}
    <Stepper
        label="Geese that {min > 0 ? 'must ' : ''}{isPlane ? 'fly along' : 'follow'}"
        title="Take along"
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
{#if movement.canTaxi}
    <button
        type="button"
        class="rb-button"
        aria-pressed={movement.isTaxiing}
        onclick={() => movement.toggleTaxi()}>Taxi one step</button
    >
{/if}
{#if movement.flock > 0}
    <div class="flock" role="group" aria-label="Geese that fly along">
        <span>Flying along</span>
        <Pile
            good={Good.Goose}
            count={movement.flock}
            size={34}
            verb="Leave one"
            flat
            can={cargo.canLeaveGoose}
            onpress={() => cargo.leaveGoose()}
        />
    </div>
{/if}
{#if cargo.hand && isCaravan(cargo.hand)}<ShowPlan caravan={cargo.hand} />{/if}
{#if geeseSwim && cargo.hand}<Sign
        >Geese can swim beside the {TRANSPORTER_NAMES[cargo.hand.kind]}</Sign
    >{/if}
{#if cargo.passenger && movement.unloads.length === 0}
    <Sign
        >The {TRANSPORTER_NAMES[cargo.passenger.kind]}
        {movement.isStuckHere
            ? 'cannot be unloaded here'
            : 'stays on board until your next Movement'}</Sign
    >
{/if}
{#if movement.isFlying && movement.landingProblem}<Sign>{movement.landingProblem}</Sign>{/if}

<style>
    button {
        min-height: 44px;
    }

    .flock {
        display: flex;
        flex: none;
        align-items: center;
        gap: 7px;
        min-height: 44px;
        margin-bottom: 12px;
        padding: 3px 4px 3px 8px;
        border: 2px solid var(--rb-ink);
        border-radius: 4px;
        font-size: 15px;
        font-weight: 700;
        line-height: 1;
        background: var(--rb-paper);
    }
</style>
