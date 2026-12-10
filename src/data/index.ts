import type { PromptDef } from './types.ts';
import { PROMPTS_A } from './prompts_a.ts';
import { PROMPTS_B } from './prompts_b.ts';

export const ALL_PROMPTS: PromptDef[] = [...PROMPTS_A, ...PROMPTS_B];
