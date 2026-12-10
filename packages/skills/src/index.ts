import type { Skill } from '@maria/core';
import { clockSkill } from './clock';
import { memorySkill } from './memory';
import { softwareDtSkill } from './software-dt';

export { clockSkill, memorySkill, softwareDtSkill };
/** Para agregar una skill: crea el archivo, impleméntala (Skill) y añádela aquí + a la config. */
export const defaultSkills: Skill[] = [memorySkill, clockSkill, softwareDtSkill];
