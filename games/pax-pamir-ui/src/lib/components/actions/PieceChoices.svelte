<script lang="ts">
    import { samePiece, type Piece as PlacedPiece } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { pieceRow } from '$lib/utils/describe.js'
    import StoryParts from '../story/StoryParts.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'

    // Pieces of the player's own in play, told by where they stand.
    let { pieces, chosen }: { pieces: PlacedPiece[]; chosen?: PlacedPiece } = $props()

    const session = getGameSession()
    const empire = $derived(session.myState?.loyalty)
</script>

{#if session.myPlayerId}
    <ChoiceRow>
        {#each pieces as piece (JSON.stringify(piece))}
            <Choice
                disabled={!session.canAct}
                chosen={chosen === undefined ? undefined : samePiece(chosen, piece)}
                onpress={() => session.choosePiece(piece)}
            >
                <span><StoryParts row={pieceRow(piece, session.myPlayerId, empire)} /></span>
            </Choice>
        {/each}
    </ChoiceRow>
{/if}
