import * as Type from 'typebox'
import {
    chosenListChoice,
    isListConfigOption,
    type ConfigOption,
    type GameConfig,
    type GameConfigOptions
} from './gameConfig.js'

export type ChoicePicture = Type.Static<typeof ChoicePicture>
export const ChoicePicture = Type.Object({
    url: Type.String({ minLength: 1 }),
    // Set where each Game gets its own, such as a map made at the start: the picture is then an
    // example for this many Players.
    examplePlayers: Type.Optional(Type.Integer({ minimum: 1 }))
})

/** Pictures of the choices of a title's list options, by option id and choice value. */
export type ChoicePictures = Type.Static<typeof ChoicePictures>
export const ChoicePictures = Type.Record(Type.String(), Type.Record(Type.String(), ChoicePicture))

export type PicturedChoice = { name: string; picture: ChoicePicture }

export function picturedChoice(
    option: ConfigOption,
    config: GameConfig,
    pictures: ChoicePictures = {}
): PicturedChoice | undefined {
    const choice = isListConfigOption(option)
        ? chosenListChoice(option, config[option.id])
        : undefined
    const picture = choice && pictures[option.id]?.[choice.value]
    return picture && { name: choice.name, picture }
}

/** What the choices of a config look like, leaving out examples: a Game looks different from those. */
export function picturedChoices(
    options: GameConfigOptions,
    config: GameConfig,
    pictures: ChoicePictures = {}
): PicturedChoice[] {
    return options
        .flatMap((option) => picturedChoice(option, config, pictures) ?? [])
        .filter(({ picture }) => picture.examplePlayers === undefined)
}
