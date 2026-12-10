import type { PromptDef } from './types.ts';
import { PROMPTS_A } from './prompts_a.ts';
import { PROMPTS_B } from './prompts_b.ts';
import { PROMPTS_C } from './prompts_c.ts';
import { PROMPTS_D } from './prompts_d.ts';
import { PROMPTS_E } from './prompts_e.ts';
import { PROMPTS_F } from './prompts_f.ts';

export const ALL_PROMPTS: PromptDef[] = [...PROMPTS_A, ...PROMPTS_B, ...PROMPTS_C, ...PROMPTS_D, ...PROMPTS_E, ...PROMPTS_F];
