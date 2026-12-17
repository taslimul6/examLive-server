/** বাংলা ২য় পত্রের পুরোনো ৭টি মোটা অধ্যায় (ch-01..07) → নতুন ২৪টি বিষয়ভিত্তিক অধ্যায় */
export function map2nd(oldCh: string, topic: string | undefined, text: string): string {
  const t = topic ?? '';
  const any = (re: RegExp) => re.test(t) || re.test(text);
  switch (oldCh) {
    case 'ch-01':
      return 'ch-01';
    case 'ch-02':
      return any(/ণ-ত্ব|ষ-ত্ব|ণত্ব|ষত্ব/) ? 'ch-03' : 'ch-02';
    case 'ch-03':
      if (any(/কারক|বিভক্তি/)) return 'ch-05';
      if (any(/লিঙ্গ/)) return 'ch-06';
      if (any(/বচন|পুরুষ/)) return 'ch-07';
      if (any(/ক্রিয়া(?!বাচক)/)) return 'ch-08';
      if (/মিশ্র শব্দ/.test(t)) return 'ch-13';
      return 'ch-04';
    case 'ch-04':
      if (/সন্ধি/.test(t)) return 'ch-09';
      if (/উপসর্গ/.test(t)) return 'ch-10';
      if (/প্রত্যয়/.test(t)) return 'ch-11';
      if (/সমাস/.test(t)) return 'ch-12';
      if (any(/সন্ধি/)) return 'ch-09';
      if (any(/উপসর্গ/)) return 'ch-10';
      if (any(/প্রত্যয়/)) return 'ch-11';
      return 'ch-12';
    case 'ch-05':
      if (any(/বিরামচিহ্ন|যতিচিহ্ন|কমা|সেমিকোলন/)) return 'ch-16';
      return any(/রূপান্তর/) ? 'ch-15' : 'ch-14';
    case 'ch-06':
      return 'ch-17';
    case 'ch-07':
      if (/প্রতিশব্দ|সমার্থক/.test(t)) return 'ch-18';
      if (/বিপরীত/.test(t)) return 'ch-19';
      if (/বাগধারা|প্রবাদ/.test(t)) return 'ch-20';
      if (/এককথায়/.test(t)) return 'ch-21';
      if (/পরিভাষা/.test(t)) return 'ch-22';
      if (/শব্দের (বিশিষ্ট )?অর্থ|বিশিষ্ট/.test(t)) return 'ch-23';
      if (any(/এর বিপরীত|বিপরীতার্থক/)) return 'ch-19';
      if (any(/এর প্রতিশব্দ|সমার্থক/)) return 'ch-18';
      if (any(/বাগধারা|প্রবাদ/)) return 'ch-20';
      if (any(/এককথায়/)) return 'ch-21';
      if (any(/পরিভাষা/)) return 'ch-22';
      return 'ch-23';
    default:
      return oldCh;
  }
}
