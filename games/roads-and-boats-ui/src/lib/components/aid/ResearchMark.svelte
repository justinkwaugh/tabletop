<script lang="ts">
    import { SUBJECT_NAMES, type Subject } from '@tabletop/roads-and-boats'
    import { researchArt } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Icon from '../ui/Icon.svelte'

    let {
        subject,
        size = 22,
        isNeed = false
    }: { subject: Subject; size?: number; isNeed?: boolean } = $props()

    const session = getGameSession()
    const isKnown = $derived(session.me?.knows(subject) === true)
</script>

<span class:known={isKnown} style:--size="{size}px">
    {#if isNeed}needs{/if}
    <img src={researchArt(subject)} alt="" />{SUBJECT_NAMES[subject]}{#if isKnown}<i
            role="img"
            aria-label="done"><Icon name="check" size={15} weight={3.6} /></i
        >{/if}
</span>

<style>
    span {
        display: inline-flex;
        gap: 5px;
        align-items: center;
        white-space: nowrap;
    }

    img {
        height: var(--size);
        border: 1px solid var(--rb-ink);
        border-radius: 2px;
    }

    .known {
        color: var(--rb-ink);
        font-weight: 700;
    }
</style>
