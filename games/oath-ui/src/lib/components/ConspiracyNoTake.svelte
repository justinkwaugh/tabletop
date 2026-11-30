<script lang="ts">
    import TokenText from '$lib/components/TokenText.svelte'
    import type { ConspiracyNoTakeLine } from '$lib/model/conspiracyTake.js'
    import type { ReasonPart } from '$lib/model/names.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // R-5.1.4.IV — why no one at the site can be taken from, one red line per player there at the
    // panel's normal size, each player named in the line's own words.
    let { lines }: { lines: ConspiracyNoTakeLine[] } = $props()

    let gameSession = getGameSession()

    function partsOf(line: ConspiracyNoTakeLine): ReasonPart[] {
        return line.kind === 'words' ? line.parts : gameSession.reasonParts(line.reason)
    }

    /** A seat as a word: "you" to its own player, else its name. */
    function seatWords(playerId: string, possessive: boolean): string {
        if (playerId === gameSession.myPlayer?.id) return possessive ? 'your' : 'you'
        const name = gameSession.getPlayerName(playerId)
        return possessive ? `${name}'s` : name
    }
</script>

{#each lines as line, i (i)}
    <p class="mb-1 text-sm text-oath-danger">
        {#each partsOf(line) as part, j (j)}{#if part.kind === 'text'}<TokenText
                    text={part.text}
                />{:else}{seatWords(part.playerId, part.possessive)}{/if}{/each}
    </p>
{/each}
