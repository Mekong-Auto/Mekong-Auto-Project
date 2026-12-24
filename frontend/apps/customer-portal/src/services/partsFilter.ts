import type { PartsPageResponse, PartSummaryDTO } from '@mekong/types';
import { getParts } from './parts';

export async function loadPartCandidates(sources: string[], sort: string, signal: AbortSignal) {
  const lists = await Promise.all(sources.map(async keyword => {
    const fetchPage = (page: number) => getParts({ keyword, status: 'ACTIVE', page, size: 100, sort });
    const first = await fetchPage(0);
    const items = [...first.content];
    for (let page = 1; page < first.totalPages; page++) {
      signal.throwIfAborted();
      items.push(...(await fetchPage(page)).content);
    }
    return items;
  }));

  const content = [...new Map(lists.flat().map(part => [part.partId, part])).values()];
  if (sources.length > 1) {
    const [field, direction] = sort.split(',');
    const collator = new Intl.Collator('vi');
    content.sort((a, b) => {
      const diff = field === 'retailPrice' ? a.retailPrice - b.retailPrice
        : field === 'partName' ? collator.compare(a.partName, b.partName) : 0;
      return (direction === 'desc' ? -diff : diff) || collator.compare(a.partNumber, b.partNumber);
    });
  }
  return content;
}

export function filterPartPage(
  items: PartSummaryDTO[], terms: string[], search: string, page: number, size: number,
): PartsPageResponse {
  const queries = terms.map(term => term.toLowerCase());
  const text = search.toLowerCase();
  const matches = items.filter(part => {
    const name = part.partName.toLowerCase();
    return part.status !== 'DISCONTINUED'
      && (!queries.length || queries.some(term => name.includes(term)))
      && (!text || name.includes(text) || part.partNumber.toLowerCase().includes(text));
  });
  const totalPages = Math.ceil(matches.length / size);
  const index = Math.max(0, Math.min(page, totalPages - 1));
  return {
    content: matches.slice(index * size, (index + 1) * size),
    page: index, size, totalElements: matches.length, totalPages,
    first: index === 0, last: index + 1 >= totalPages,
  };
}
