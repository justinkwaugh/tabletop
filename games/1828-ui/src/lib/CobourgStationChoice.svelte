<script lang="ts">
    import { TitlePrompt } from '@tabletop/18xx-ui'
    import type { Session1828 } from './session.svelte.js'
    let { session, companyId }: { session: Session1828; companyId: string } = $props()
</script>

<TitlePrompt
    text="Replace the C&P station in Peterborough with a {session.companyInitials(
        companyId
    )} station, as this round’s station?"
>
    <span class="choices"
        ><button
            class="action-button inline-action"
            disabled={session.actionsLocked}
            onclick={() => session.replaceCobourgStation(true)}>Replace</button
        ><button
            class="action-button inline-action"
            disabled={session.actionsLocked}
            onclick={() => session.replaceCobourgStation(false)}>Leave it blocking</button
        ></span
    >
</TitlePrompt>

<style>
    /* A prompt's choices wrap below its question together, never one by one. */
    .choices {
        display: inline-flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 6px;
    }
</style>
