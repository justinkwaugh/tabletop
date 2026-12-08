/** How a stopped instruction may resume: ignoring the change that stopped it, or as it was. */
export type InstructionResumption<Stop extends string> = { ignoring?: Stop }
