<script lang="ts">
    import {
        ActionType,
        Discipline,
        SCHOLARS_PER_DISCIPLINE
    } from '@tabletop/bridges-of-shangri-la'
    import { assertExists } from '@tabletop/common'
    import { PlayerName } from '@tabletop/frontend-components'
    import bridgeIcon from '$lib/images/bridge-icon.webp'
    import { DisciplinesByDepth } from '$lib/board/geometry.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte'
    import type { TurnAction } from '$lib/model/turnDraft.js'
    import { describeAction } from '$lib/utils/describeAction.js'
    import { strongerVillage, tieBreak } from '$lib/utils/migrationDetails.js'
    import { plural } from '$lib/utils/names.js'
    import ActionLine from './ActionLine.svelte'
    import ScholarIcon from './ScholarIcon.svelte'

    const session = getGameSession()

    const CHOICES: { action: TurnAction; verb: string; rest: string }[] = [
        { action: ActionType.PlaceMaster, verb: 'Install', rest: 'a Master' },
        { action: ActionType.RecruitStudents, verb: 'Recruit', rest: 'Two Students' },
        { action: ActionType.BeginJourney, verb: 'Migrate', rest: 'Students' }
    ]

    function pictured(action: TurnAction): Discipline[] {
        return action === ActionType.RecruitStudents
            ? [Discipline.Mask, Discipline.Moon]
            : [Discipline.Eye]
    }

    const myTone = $derived(session.myPlayer ? session.toneOf(session.myPlayer.id) : undefined)
    const choosing = $derived(session.canAct && !session.deploying && !session.recruitingSecond)
    const remaining = $derived(
        session.myPlayerState
            ? DisciplinesByDepth.map((discipline) => ({
                  discipline,
                  placed: (session.myPlayerState?.pieces[discipline] ?? 0) < SCHOLARS_PER_DISCIPLINE
              }))
            : []
    )

    const prompt = $derived.by(() => {
        if (session.deploying) {
            return 'Place one scholar of each discipline'
        }
        if (session.recruitingSecond) {
            return 'Choose a second master to take a student'
        }
        if (!session.activeAction) {
            return session.canPass ? 'You have no legal action' : 'Choose an action'
        }
        switch (session.activeAction) {
            case ActionType.PlaceMaster:
                return 'Choose an empty slot for the new master'
            case ActionType.RecruitStudents:
                return 'Choose a master to take a student'
            case ActionType.BeginJourney:
                return session.origin === undefined
                    ? 'Choose the village your students leave'
                    : 'Choose the village they migrate to'
        }
    })

    const previewText = $derived.by(() => {
        if (!session.preview) {
            return undefined
        }
        const { origin, destination, originStronger } = session.preview
        const scholars = tieBreak(session.preview)
            ? ''
            : originStronger
              ? `, ${origin.scholars} to ${destination.scholars}`
              : `, ${destination.scholars} to ${origin.scholars}`
        const effect = originStronger ? 'students displace rivals' : 'only empty slots are filled'
        return `${strongerVillage(session.preview)}${scholars}: ${effect}`
    })

    const lastLine = $derived.by(() => {
        const action = session.currentAction
        if (!action) {
            return undefined
        }
        const line = describeAction(action, (playerId) => session.getPlayerName(playerId))
        return line && { line, playerId: action.playerId }
    })

    const waitingFor = $derived.by(() => {
        if (session.isInDeployment) {
            return 'to place a scholar'
        }
        return session.recruitingSecond ? 'to recruit a second student' : 'to choose an action'
    })

    async function migrateHere() {
        const destination = session.confirmableDestination
        assertExists(destination, 'A destination is being considered')
        await session.migrateTo(destination)
    }
</script>

{#snippet told()}
    {#if lastLine}
        <div class="told">
            {#if lastLine.playerId}<PlayerName playerId={lastLine.playerId} />{/if}
            <ActionLine line={lastLine.line} wide={true} />
        </div>
    {:else}
        <div class="told">The game begins</div>
    {/if}
{/snippet}

<div class="panel">
    {#if session.isViewingHistory}
        {@render told()}
    {:else if session.canAct}
        {#if choosing && !session.canPass}
            <div class="choices">
                {#each CHOICES as { action, verb, rest } (action)}
                    <button
                        type="button"
                        class="choice"
                        class:chosen={session.activeAction === action}
                        disabled={!session.availableActions.includes(action)}
                        aria-pressed={session.activeAction === action}
                        onclick={() => session.chooseAction(action)}
                    >
                        <span class="picture">
                            {#if action === ActionType.BeginJourney}
                                <img src={bridgeIcon} alt="" />
                            {:else if myTone}
                                {#each pictured(action) as discipline (discipline)}
                                    <ScholarIcon
                                        {discipline}
                                        tone={myTone}
                                        shows={action === ActionType.RecruitStudents
                                            ? 'stack'
                                            : 'master'}
                                        size={27}
                                    />
                                {/each}
                            {/if}
                        </span>
                        <span class="label">{verb} <span class="rest">{rest}</span></span>
                    </button>
                {/each}
            </div>
        {/if}
        <div class="prompt" class:migrating={session.activeAction === ActionType.BeginJourney}>
            {#if previewText && session.preview}
                <span>{previewText}</span>
                {#if session.confirmableDestination !== undefined}
                    <button type="button" class="confirm" onclick={migrateHere}>
                        Migrate {plural(session.preview.migrants.length, 'student')}
                    </button>
                {/if}
            {:else}
                <span>{prompt}</span>
            {/if}
            {#if session.canPass}
                <button type="button" class="confirm" onclick={() => session.pass()}>
                    {session.recruitingSecond ? 'Recruit only one' : 'Pass'}
                </button>
            {/if}
        </div>
        {#if session.deploying && myTone}
            <div class="remaining">
                {#each remaining as { discipline, placed } (discipline)}
                    <span class:placed>
                        <ScholarIcon {discipline} tone={myTone} size={38} />
                    </span>
                {/each}
            </div>
        {/if}
    {:else}
        {@render told()}
        <div class="waiting">
            Waiting for
            <PlayerName playerId={session.gameState.activePlayerIds[0]} />
            {waitingFor}
        </div>
    {/if}
</div>

<style>
    .panel {
        display: flex;
        flex-direction: column;
        gap: 7px;
        align-items: center;
        justify-content: center;
        min-height: 109px;
        padding: 9px 14px 8px;
        font:
            500 18px/1.25 'Bridges Body',
            system-ui,
            sans-serif;
        text-align: center;
    }

    .choices {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        justify-content: center;
    }

    .choice {
        display: flex;
        align-items: center;
        gap: 9px;
        height: 46px;
        padding: 0 16px 0 11px;
        border: 2px solid #1b1712;
        border-radius: 8px;
        background: #fff4dc;
        font:
            20px/1 'Bridges Display',
            Georgia,
            serif;
        cursor: pointer;
    }

    .choice:hover:enabled {
        background: #ffffff;
    }

    .choice.chosen,
    .choice.chosen:hover:enabled {
        background: #0a7fc2;
        color: #ffffff;
    }

    .choice:disabled {
        opacity: 0.4;
        cursor: default;
    }

    .picture {
        display: flex;
        align-items: center;
        gap: 2px;
        justify-content: center;
        min-width: 36px;
    }

    .picture img {
        width: 44px;
        max-width: none;
    }

    .prompt {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
        align-items: center;
        justify-content: center;
        min-height: 32px;
    }

    .confirm {
        padding: 5px 14px 6px;
        border: 2px solid #1b1712;
        border-radius: 6px;
        background: #fff4dc;
        font:
            18px/1 'Bridges Display',
            Georgia,
            serif;
        cursor: pointer;
    }

    .confirm:hover {
        background: #ffffff;
    }

    .remaining {
        display: flex;
        gap: 9px;
    }

    .placed {
        opacity: 0.2;
    }

    .told {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 8px;
        align-items: center;
        justify-content: center;
        min-height: 34px;
    }

    .waiting {
        font-size: 16px;
    }

    @media (max-width: 639px) {
        .panel {
            gap: 5px;
            min-height: 116px;
            padding: 6px 8px 4px;
            font-size: 15px;
        }

        .choices {
            flex-wrap: nowrap;
            gap: 6px;
            width: 100%;
        }

        .choice {
            flex: 1;
            flex-direction: column;
            gap: 3px;
            justify-content: center;
            height: 70px;
            padding: 2px;
            font-size: 17px;
        }

        .picture {
            height: 38px;
            align-items: center;
        }

        .rest {
            display: none;
        }

        .prompt {
            min-height: 26px;
        }

        .prompt.migrating {
            min-height: 92px;
        }

        .waiting {
            font-size: 14px;
        }
    }
</style>
