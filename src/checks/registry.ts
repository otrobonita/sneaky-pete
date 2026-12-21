import { compareCodeUnits } from '../core/text.js';
import type { CatalogId } from '../core/types.js';
import type { LaneZeroCheck } from './check.js';
import { sp01 } from './sp01.js';
import { sp02 } from './sp02.js';
import { sp03 } from './sp03.js';
import { sp04 } from './sp04.js';
import { sp05 } from './sp05.js';
import { sp06 } from './sp06.js';
import { sp07 } from './sp07.js';
import { sp08 } from './sp08.js';
import { sp09 } from './sp09.js';
import { sp10 } from './sp10.js';
import { sp11 } from './sp11.js';
import { sp12 } from './sp12.js';
import { sp13 } from './sp13.js';
import { sp14 } from './sp14.js';
import { sp15 } from './sp15.js';
import { sp16 } from './sp16.js';
import { sp17 } from './sp17.js';
import { sp18 } from './sp18.js';
import { sp19 } from './sp19.js';
import { sp20 } from './sp20.js';
import { sp21 } from './sp21.js';
import { sp22 } from './sp22.js';
import { sp23 } from './sp23.js';
import { sp24 } from './sp24.js';
import { sp25 } from './sp25.js';
import { sp26 } from './sp26.js';
import { sp27 } from './sp27.js';
import { sp28 } from './sp28.js';
import { sp29 } from './sp29.js';
import { sp30 } from './sp30.js';
import { sp31 } from './sp31.js';
import { sp32 } from './sp32.js';
import { sp33 } from './sp33.js';
import { sp34 } from './sp34.js';
import { sp36 } from './sp36.js';
import { sp37 } from './sp37.js';
import { sp38 } from './sp38.js';
import { sp39 } from './sp39.js';
import { sp40 } from './sp40.js';
import { sp41 } from './sp41.js';
import { sp42 } from './sp42.js';
import { sp43 } from './sp43.js';
import { sp44 } from './sp44.js';
import { sp45 } from './sp45.js';
import { sp46 } from './sp46.js';
import { sp47 } from './sp47.js';
import { sp48 } from './sp48.js';
import { sp49 } from './sp49.js';
import { sp50 } from './sp50.js';

/** Every lane 0 check that is built, in catalog order. */
export const LANE_ZERO_CHECKS: readonly LaneZeroCheck[] = [
  sp01, sp02, sp03, sp04, sp05, sp06, sp07, sp08, sp09, sp10, sp11, sp12, sp13, sp14, sp15, sp16, sp17, sp18, sp19, sp20, sp21, sp22, sp23, sp24, sp25, sp26, sp27, sp28, sp29, sp30, sp31, sp32, sp33, sp34, sp36, sp37, sp38, sp39, sp40, sp41, sp42, sp43, sp44, sp45, sp46, sp47, sp48, sp49, sp50,
].sort((a, b) => compareCodeUnits(a.catalogId, b.catalogId));

export function laneZeroCheckFor(catalogId: CatalogId): LaneZeroCheck | null {
  return LANE_ZERO_CHECKS.find((check) => check.catalogId === catalogId) ?? null;
}

/** The catalog identifiers that have a built lane 0 check. */
export function builtCatalogIds(): CatalogId[] {
  return LANE_ZERO_CHECKS.map((check) => check.catalogId);
}
