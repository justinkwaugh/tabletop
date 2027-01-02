<script lang="ts">
    import type { Snippet } from 'svelte'
    import { getTableSession } from '../model/tableContext.svelte.js'
    import type { Phrase } from '../words/phrase.js'
    import { toldPieces } from '../words/toldPieces.js'
    import PhraseLine from './PhraseLine.svelte'
    import PowerCoin from './PowerCoin.svelte'
    import PromptWords from './PromptWords.svelte'

    // What the panel says while the viewer waits: the last turn as the history tells it, the coins
    // and pyramids among its words, but in one sentence, as the panel keeps room for two lines; or
    // words alone. A title that draws more in its history gives the same here (`line`).
    let { line }: { line?: Snippet<[Phrase]> } = $props()

    const session = getTableSession()
    const told = $derived(session.waitingLine)
</script>

{#if typeof told === 'string'}
    <PromptWords text={told} />
{:else}
    <span class="words"
        >{#each toldPieces(session.factionLabel(told.factionId), told) as piece, index (index)}{index >
            0
                ? ' '
                : ''}<span class="piece"
                >{#each piece as bit, at (at)}{#if bit.kind === 'name'}<b>{bit.words}</b
                        >{:else if bit.kind === 'coin'}<svg
                            class="coin"
                            viewBox="-13 -13 26 26"
                            aria-hidden="true"><PowerCoin kind={bit.face} /></svg
                        >{:else if line}{@render line(bit.phrase)}{:else}<PhraseLine
                            step={bit.phrase}
                        />{/if}{/each}</span
            >{/each}</span
    >
{/if}

<style>
    /* The prompts' coin, a little apart from the words it stands before. */
    .words .coin {
        margin-right: 0.25em;
    }
</style>
