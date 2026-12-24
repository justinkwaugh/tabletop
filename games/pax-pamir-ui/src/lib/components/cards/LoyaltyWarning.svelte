<script lang="ts">
    import {
        Capability,
        EMPIRE_NAMES,
        cardDefinition,
        owedFor,
        type Empire
    } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Rupees from '../pieces/Rupees.svelte'

    // What it costs the player to change sides.
    let { empire }: { empire: Empire } = $props()

    const session = getGameSession()
    const owed = $derived(
        owedFor(
            session.gameState,
            (session.myState?.patriots() ?? []).filter(
                (cardId) => cardDefinition(cardId).patriot !== empire
            )
        )
    )
    const trusted = $derived(
        session.myState?.capabilities?.some(({ cardId }) => cardId === Capability.Trustworthy)
    )
</script>

You would become loyal to {EMPIRE_NAMES[empire]}, and lose the gifts, prizes and Patriots of your
old loyalty{#if owed > 0}{' '}and pay back <Rupees count={owed} size={15} /> for those that are Leveraged{/if}.{#if trusted}{' '}Trustworthy
    goes with it.{/if}
