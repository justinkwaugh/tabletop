const RegexSyntax = /[.*+?^${}()|[\]\\]/g

/** Longest first, so a term never loses to a shorter one it contains. */
export function termAlternation(terms: readonly string[]): string {
    return terms
        .filter(Boolean)
        .toSorted((first, second) => second.length - first.length)
        .map((term) => term.replace(RegexSyntax, '\\$&'))
        .join('|')
}
