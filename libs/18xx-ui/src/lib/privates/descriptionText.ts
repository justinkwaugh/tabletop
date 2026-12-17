/**
 * A private's description: paragraphs apart by a blank line, the first, in ``**`` marks, its bold
 * opening.
 */
export type DescriptionParagraph = { text: string; intro: boolean }

export function descriptionParagraphs(description: string): DescriptionParagraph[] {
    return description
        .split('\n\n')
        .map((paragraph) =>
            paragraph.startsWith('**') && paragraph.endsWith('**')
                ? { text: paragraph.slice(2, -2), intro: true }
                : { text: paragraph, intro: false }
        )
}

/** The description's bold opening, if it has one. */
export function descriptionIntro(description: string): string | undefined {
    const [first] = descriptionParagraphs(description)
    return first?.intro ? first.text : undefined
}

/** The description on one line, as plain text. */
export function plainDescription(description: string): string {
    return descriptionParagraphs(description)
        .map((paragraph) => paragraph.text)
        .join(' ')
}
