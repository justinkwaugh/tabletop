<script lang="ts">
    import { ActionType } from '@tabletop/bridges-of-shangri-la'
    import { Floater } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte'
    import { DisciplineNames } from '$lib/utils/names.js'
    import ScholarIcon from './ScholarIcon.svelte'

    const session = getGameSession()

    const slots = $derived(
        session.slotTargets.filter(({ village }) => village === session.pickerVillage)
    )
    const tone = $derived(session.myPlayer ? session.toneOf(session.myPlayer.id) : undefined)
</script>

{#if session.pickerVillage !== undefined && tone && !session.updatingVisibleState}
    {#key session.pickerVillage}
        <Floater
            reference="#bridges-village-{session.pickerVillage}"
            placement="top"
            onClose={() => session.closePicker()}
        >
            <div class="picker">
                {#each slots as slot (slot.masterType)}
                    <button type="button" onclick={() => session.chooseSlot(slot)}>
                        <ScholarIcon
                            discipline={slot.masterType}
                            {tone}
                            shows={session.activeAction === ActionType.RecruitStudents
                                ? 'stack'
                                : 'master'}
                            size={46}
                        />
                        {DisciplineNames[slot.masterType]}
                    </button>
                {/each}
            </div>
        </Floater>
    {/key}
{/if}

<style>
    .picker {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        justify-content: center;
        max-width: 300px;
        padding: 7px;
        border: 2px solid #1b1712;
        border-radius: 10px;
        background: #fde3b4;
        color: #1b1712;
    }

    button {
        display: flex;
        flex-direction: column;
        gap: 3px;
        align-items: center;
        width: 68px;
        padding: 5px 2px;
        font:
            500 14px/1 'Bridges Body',
            system-ui,
            sans-serif;
    }
</style>
