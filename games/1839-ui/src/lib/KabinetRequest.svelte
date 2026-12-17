<script lang="ts">
    import { CompanyToken } from '@tabletop/18xx-ui'
    import './titleActions.css'
    import type { Session1839 } from './session.svelte.js'
    let { session }: { session: Session1839 } = $props()
    const locked = $derived(!session.canChooseAction)
    const requested = $derived(session.kabinetRequestCompanyId)
</script>

<!-- The owner cannot watch for another director's station step, so asks ahead (§14.2.3.2.1). -->
{#if session.choosingKabinetRequest}
    <section class="title-panel" aria-label="Kabinet-Rochussen request">
        <span>Pause play at which company’s next station step?</span>
        <p class="note">
            You may then request to move one of its stations with the Kabinet-Rochussen.
        </p>
        <div class="choices">
            {#each session.kabinetRequestChoices as companyId (companyId)}
                <button
                    class="choice"
                    disabled={locked}
                    onclick={() => void session.requestKabinet(companyId)}
                    ><CompanyToken
                        appearance={session.mapView.stations[companyId]}
                        size={22}
                    />{session.actionCompanyName(companyId)}</button
                >
            {/each}
        </div>
    </section>
{:else if requested && session.canRequestKabinet && !session.canPassKabinet}
    <div class="title-panel request" role="group" aria-label="Kabinet-Rochussen request">
        <span class="standing"
            ><CompanyToken appearance={session.mapView.stations[requested]} size={18} />Play will
            pause for you at {session.actionCompanyName(requested)}’s next station step.</span
        >
        <div class="links">
            {#if session.kabinetRequestChoices.length}
                <button
                    class="quiet"
                    disabled={locked}
                    onclick={() => session.chooseKabinetRequest()}>Change…</button
                >
            {/if}
            <button class="quiet" disabled={locked} onclick={() => void session.requestKabinet()}
                >Withdraw</button
            >
        </div>
    </div>
{:else if session.kabinetRequestChoices.length && !session.canPassKabinet}
    <div class="title-panel request" role="group" aria-label="Kabinet-Rochussen request">
        <button class="quiet" onclick={() => session.chooseKabinetRequest()}
            >Move another company’s station with the Kabinet-Rochussen…</button
        >
    </div>
{/if}

<style>
    .standing {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }
    .links {
        display: flex;
        gap: 12px;
    }
</style>
