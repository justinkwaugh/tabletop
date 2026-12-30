<script lang="ts">
    import TimeCard from '$lib/race/TimeCard.svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import BeltGroup from './BeltGroup.svelte'
    import Step from './Step.svelte'

    const session = getGameSession()
    const winners = $derived(session.gameState.winningPlayerIds)
    const isTied = $derived.by(() => {
        const wealth = session.gameState.players.map((player) => player.wealth)
        const most = Math.max(...wealth)
        return wealth.filter((sum) => sum === most).length > 1
    })
    const prompt = $derived.by(() => {
        const [winner] = winners
        if (session.gameCall || winner === undefined || session.race.isUnderway) return undefined
        const verb = winner === session.me?.playerId ? 'win' : 'wins'
        const told = `${session.nameOf(winner)} ${verb} as the richest industrialist.`
        return isTied ? `${told} Ties go to the player who sells first.` : told
    })
</script>

<Step
    headline={session.gameCall ? ['The', 'game was', 'called'] : ['The', 'race', 'is run']}
    short={session.gameCall ? 'Called' : 'Race is run'}
    {prompt}
>
    {#snippet belt()}
        <BeltGroup title="The time card"><TimeCard /></BeltGroup>
    {/snippet}
</Step>
