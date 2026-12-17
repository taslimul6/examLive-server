import type { MoreQ } from '../qh.js';
import { BANGLA_MORE } from './bangla.js';
import { ENG2_A } from './english2a.js';
import { ENG2_B } from './english2b.js';
import { ENG1 } from './english1.js';
import { ICT_MORE } from './ict.js';
import { PHYSICS2 } from './physics2.js';
import { CHEM1, CHEM2 } from './chemistry.js';
import { HM1, HM2 } from './highermath.js';
import { BIO1 } from './bio1.js';
import { BIO2 } from './bio2.js';
import { EXTRA } from './extra.js';
import { PHYSICS1 } from './physics1.js';

export const ALL_MORE: MoreQ[] = [...BANGLA_MORE, ...ENG2_A, ...ENG2_B, ...ENG1, ...ICT_MORE, ...PHYSICS1, ...PHYSICS2, ...CHEM1, ...CHEM2, ...HM1, ...HM2, ...BIO1, ...BIO2, ...EXTRA];

// gen/ ফোল্ডারের সব ফাইলের এক্সপোর্ট করা MoreQ[] স্বয়ংক্রিয়ভাবে যুক্ত হয়
import { readdirSync } from 'node:fs';
const genDir = new URL('./gen/', import.meta.url);
for (const f of readdirSync(genDir).filter((x) => x.endsWith('.ts')).sort()) {
  const mod = (await import(new URL(f, genDir).href)) as Record<string, unknown>;
  for (const v of Object.values(mod)) if (Array.isArray(v)) ALL_MORE.push(...(v as MoreQ[]));
}
