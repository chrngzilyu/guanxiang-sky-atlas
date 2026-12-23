import { shallowRef } from 'vue'

export type WikiEntry = {
  title: string
  revision: number
  lead?: string
  sections?: { heading: string; paragraphs: string[] }[]
}
export const wiki = shallowRef<Record<string, WikiEntry>>({})
export const wikiUrl = (entry: WikiEntry) =>
  'https://zh.wikipedia.org/w/index.php?oldid=' + entry.revision + '&variant=zh-cn'

export async function loadWiki(signal: AbortSignal) {
  try {
    const res = await fetch(import.meta.env.BASE_URL + 'data/wiki.json', { signal })
    if (!res.ok) return
    const data = await res.json()
    if (data?.['hip:32349']?.lead && !signal.aborted) wiki.value = data
  } catch {
    // The local observation reader remains available even without the optional text pack.
  }
}
