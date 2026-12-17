import { subjects } from '../../db/collections.js';
import { SUBJECT_SEEDS } from '../../db/subjects.seed.js';

/** বিষয় সিড — স্লাগ আছে এমন বিষয় বদলায় না, শুধু নতুন যোগ হয় (আইডেমপোটেন্ট) */
export async function seedSubjects(): Promise<number> {
  let added = 0;
  const now = new Date();
  for (const s of SUBJECT_SEEDS) {
    const r = await subjects().updateOne(
      { slug: s.slug },
      {
        $setOnInsert: {
          slug: s.slug,
          nameBn: s.nameBn,
          nameEn: s.nameEn,
          group: s.group,
          chapters: s.chapters.map((nameBn, i) => ({
            id: `ch-${String(i + 1).padStart(2, '0')}`,
            no: i + 1,
            nameBn,
            topics: [],
          })),
          isActive: true,
          createdAt: now,
          updatedAt: now,
        },
      },
      { upsert: true },
    );
    if (r.upsertedCount) added++;
  }
  return added;
}

export async function getSubject(slug: string) {
  return subjects().findOne({ slug, isActive: true });
}

export async function chapterExists(slug: string, chapterId: string) {
  const s = await getSubject(slug);
  return !!s?.chapters.some((c) => c.id === chapterId);
}
