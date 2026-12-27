<script lang="ts">
    import { Input, Label, Toggle, Helper } from 'flowbite-svelte'
    import { OptionPicture } from '@tabletop/frontend-components'
    import TournamentSelect from './TournamentSelect.svelte'
    import { m } from '$lib/paraglide/messages'
    import { unsuitedChoiceText } from '$lib/utils/gameOptions'
    import {
        ConfigOptionType,
        listOptionDescription,
        picturedChoice,
        type ChoicePictures,
        type ConfigOption,
        type TableOptions
    } from '@tabletop/common'

    let {
        table,
        pictures,
        onupdate,
        idPrefix = 'tournament-option',
        seated = true
    }: {
        table: TableOptions
        pictures?: ChoicePictures
        onupdate: (option: ConfigOption, value: string | number | boolean | null) => void
        idPrefix?: string
        // These Games assign seats, so an option the seat decides cannot be chosen.
        seated?: boolean
    } = $props()

    let config = $derived(table.config)
</script>

<div class="space-y-3">
    {#each table.offered as option (option.id)}
        {@const value = config[option.id]}
        {@const required = table.required.find(({ optionId }) => optionId === option.id)}
        <div>
            {#if seated && option.seatedValue}
                <Label for={`${idPrefix}-${option.id}`} class="mb-2">{option.name}</Label>
                <Input id={`${idPrefix}-${option.id}`} value={option.seatedValue} disabled />
                <Helper class="mt-1 text-[.65rem] leading-tight"
                    >{m.tournaments_seated_option_help()}</Helper
                >
            {:else if option.type === ConfigOptionType.Boolean}
                <Toggle
                    id={`${idPrefix}-${option.id}`}
                    checked={config[option.id] === true}
                    disabled={required !== undefined}
                    onchange={(event) => onupdate(option, event.currentTarget.checked)}
                >
                    <div class="flex flex-col items-start leading-tight">
                        {option.name}
                        <Helper class="text-[.65rem] leading-tight dark:text-gray-400"
                            >{option.description}</Helper
                        >
                        {#if required}<Helper class="mt-1 text-xs leading-tight"
                                >{m.games_option_required_by({
                                    choice: required.requiredBy
                                })}</Helper
                            >{/if}
                    </div>
                </Toggle>
            {:else}
                <Label for={`${idPrefix}-${option.id}`} class="mb-2">{option.name}</Label>
                {#if option.type === ConfigOptionType.List}
                    <TournamentSelect
                        id={`${idPrefix}-${option.id}`}
                        value={String(config[option.id] ?? '')}
                        options={option.options}
                        onchange={(value) => onupdate(option, value)}
                    />
                {:else if option.type === ConfigOptionType.NumberInput}
                    <Input
                        id={`${idPrefix}-${option.id}`}
                        type="number"
                        value={typeof value === 'number' ? value : undefined}
                        onchange={(event) =>
                            onupdate(
                                option,
                                event.currentTarget.value === ''
                                    ? null
                                    : event.currentTarget.valueAsNumber
                            )}
                    />
                {:else}
                    <Input
                        id={`${idPrefix}-${option.id}`}
                        value={String(config[option.id] ?? '')}
                        onchange={(event) => onupdate(option, event.currentTarget.value)}
                    />
                {/if}
                {@const description =
                    option.type === ConfigOptionType.List
                        ? listOptionDescription(option, value)
                        : option.description}
                {#if description}<Helper class="mt-1 text-[.65rem] leading-tight"
                        >{description}</Helper
                    >{/if}
                {#each table.unsuited.filter(({ optionId }) => optionId === option.id) as choice (choice.name)}
                    <Helper class="mt-1 text-xs leading-tight">{unsuitedChoiceText(choice)}</Helper>
                {/each}
                {@const shown = picturedChoice(option, config, pictures)}
                {#if shown}
                    <div class="mt-3">
                        <OptionPicture
                            {...shown}
                            caption={shown.picture.examplePlayers
                                ? m.games_option_example_picture({
                                      count: shown.picture.examplePlayers
                                  })
                                : undefined}
                        />
                    </div>
                {/if}
            {/if}
        </div>
    {/each}
</div>
