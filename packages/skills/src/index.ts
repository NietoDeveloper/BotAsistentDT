import type { Skill } from '@bot/core';
import { analyticsSkill } from './analytics';
import { clockSkill } from './clock';
import { memorySkill } from './memory';
import { knowledgeSkill } from './knowledge';

export { analyticsSkill, clockSkill, memorySkill, knowledgeSkill };
/** Para agregar una skill: crea el archivo, impleméntala (Skill) y añádela aquí + a la config. */
export const defaultSkills: Skill[] = [memorySkill, clockSkill, analyticsSkill, knowledgeSkill];
