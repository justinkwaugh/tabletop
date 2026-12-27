<script lang="ts">
    import { Capability } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Cube from '../pieces/Cube.svelte'
    import Slip from './Slip.svelte'
    import SlipButton from './SlipButton.svelte'

    let { playerId, ready = false }: { playerId: string; ready?: boolean } = $props()

    const session = getGameSession()
    const inHand = $derived(ready && session.power?.release === true)
    const waiting = $derived(!session.acting || session.choosingCards)
</script>

<Slip chosen={inHand} receding={ready && session.choosingCards && !inHand}>
    <span>Prisoners</span>
    {#each session.prisonersOf(playerId) as ownerId, index (index)}
        <Cube
            playerId={ownerId}
            size={15}
            label="Prisoner of {session.nameOf(playerId)}, a spy of {session.nameOf(ownerId)}"
        />
    {/each}
    {#if ready}
        <SlipButton
            label="Release a prisoner"
            dull={waiting}
            disabled={waiting || !session.canAct}
            onpress={() => session.startPower({ capability: Capability.Dungeon, release: true })}
            >Release</SlipButton
        >
    {/if}
</Slip>
