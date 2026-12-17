<script lang="ts">
    import { DRAWN, endingOf } from '$lib/history/ending.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()

    const isMe = (playerId: string) => playerId === session.myPlayer?.id

    function lossOf(playerId: string, homeworldGone: boolean): string {
        if (homeworldGone) {
            return isMe(playerId)
                ? 'Your homeworld is gone'
                : `${session.getPlayerName(playerId)}'s homeworld is gone`
        }
        return isMe(playerId)
            ? 'You have no ship left at home'
            : `${session.getPlayerName(playerId)} has no ship left at home`
    }

    const line = $derived.by(() => {
        const ending = endingOf(session.gameState)
        if (ending.kind === 'drawn') return DRAWN[ending.reason]
        const win = isMe(ending.winnerId)
            ? 'you win'
            : `${session.getPlayerName(ending.winnerId)} wins`
        return `${lossOf(ending.loserId, ending.homeworldGone)}: ${win}`
    })
</script>

<span class="font-semibold">{line}</span>
