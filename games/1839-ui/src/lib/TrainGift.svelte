<script lang="ts">
    import { CompanyToken, TitlePrompt } from '@tabletop/18xx-ui'
    import './titleActions.css'
    import type { Session1839 } from './session.svelte.js'
    let { session }: { session: Session1839 } = $props()
</script>

{#if session.givingTrain}
    <section class="title-panel" aria-label="Give a train">
        <span>Which company takes Diepenbrock’s R4?</span>
        <div class="choices">
            {#each session.giftCompanyIds as companyId (companyId)}
                <button
                    class="choice"
                    disabled={!session.canChooseAction}
                    onclick={() => void session.giveTrain(companyId)}
                    ><CompanyToken
                        appearance={session.mapView.stations[companyId]}
                        size={22}
                    />{session.companyInitials(companyId)}</button
                >
            {/each}
        </div>
    </section>
{:else if session.giftCompanyIds.length && session.givesTrainOutOfTurn}
    <div class="title-panel request" role="group" aria-label="Give a train">
        <button class="quiet" onclick={() => session.chooseGift()}
            >Give Diepenbrock’s R4 to a company…</button
        >
    </div>
{:else if session.giftCompanyIds.length}
    <TitlePrompt
        text="Diepenbrock’s R4 train is yours to give to a company."
        answer={{ label: 'Give it', onAct: () => session.chooseGift() }}
    />
{/if}
