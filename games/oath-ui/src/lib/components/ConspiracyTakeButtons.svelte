<script lang="ts">
    import type { ConspiracyTake } from '@tabletop/oath'
    import AnswerButton from '$lib/components/AnswerButton.svelte'
    import TokenText from '$lib/components/TokenText.svelte'
    import { ChoiceWidth } from '$lib/model/choiceWidth.svelte.js'
    import { takeConsequence } from '$lib/model/conspiracyTake.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // R-5.1.4.IV — the take step's last action. A chosen banner's loss in rose (R-2.5.3, R-10.23),
    // then "Take it · burn 1 [secret]" once a tile is chosen, the gold-outline primary, and "Take
    // nothing", always there, the plain answer: both send the play, one width, the wider's, 44 px
    // tall on a phone. An answer the engine refuses shows its red line in its place.
    let {
        prize,
        takeReason,
        withoutTakeReason,
        ontake,
        onwithout
    }: {
        /** The tile chosen; none at first. */
        prize: ConspiracyTake | undefined
        /** Why the engine refuses the play with the chosen tile. */
        takeReason: string | undefined
        /** Why the engine refuses the play with no take. */
        withoutTakeReason: string | undefined
        ontake: () => void
        onwithout: () => void
    } = $props()

    const TAKE_IT = 'Take it · burn 1 secret'

    let gameSession = getGameSession()
    let busy = $derived(gameSession.busy)
    const width = new ChoiceWidth()

    let consequence = $derived(prize ? takeConsequence(gameSession.gameState, prize) : undefined)
    let reasons = $derived(
        [prize ? takeReason : undefined, withoutTakeReason].filter(
            (reason, i, all): reason is string => reason !== undefined && all.indexOf(reason) === i
        )
    )
</script>

{#if consequence}
    <p class="text-sm text-oath-danger" data-take-consequence>
        <TokenText text={consequence} />
    </p>
{/if}
{#each reasons as reason (reason)}
    <p class="text-[11px] text-oath-danger">
        <TokenText text={gameSession.humanizeReason(reason) ?? ''} />
    </p>
{/each}
<div class="flex flex-wrap gap-2" role="group" data-take-buttons>
    {#if prize && takeReason === undefined}
        <AnswerButton primary {width} disabled={busy} label={TAKE_IT} onclick={ontake}>
            <TokenText text={TAKE_IT} />
        </AnswerButton>
    {/if}
    {#if withoutTakeReason === undefined}
        <AnswerButton {width} disabled={busy} onclick={onwithout}>Take nothing</AnswerButton>
    {/if}
</div>
