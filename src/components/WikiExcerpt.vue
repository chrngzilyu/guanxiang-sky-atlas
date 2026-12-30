<script setup lang="ts">
import { computed } from 'vue'
import { wiki, wikiUrl } from '../astro/wiki'
const props = defineProps<{ subject: string }>()
const entry = computed(() => wiki.value[props.subject])
const topics = computed(() =>
  entry.value?.sections
    ?.map((section) => section.heading)
    .filter((heading) => heading && heading.length <= 8)
    .slice(0, 2)
    .join(' · '),
)
</script>

<template>
  <section v-if="entry?.lead" :key="subject" class="wiki-excerpt reader">
    <p class="star-summary">{{ entry.lead }}</p>
    <details v-if="entry.sections?.length" class="wiki-more">
      <summary>
        <span class="more">继续阅读</span><span class="less">收起选段</span>
        <span v-if="topics" class="topics">{{ topics }}</span>
      </summary>
      <section v-for="(part, i) in entry.sections" :key="i">
        <h3 v-if="part.heading">{{ part.heading }}</h3>
        <p v-for="(text, j) in part.paragraphs" :key="j">{{ text }}</p>
      </section>
    </details>
    <div class="wiki-credit">
      <a
        :href="wikiUrl(entry)"
        target="_blank"
        rel="noopener noreferrer"
        :title="'中文维基百科《' + entry.title + '》贡献者 · 版本 ' + entry.revision"
        >维基百科贡献者 ↗</a
      >
      <span>简体节选</span>
      <a
        href="https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans"
        target="_blank"
        rel="license noopener noreferrer"
        >CC BY-SA 4.0</a
      >
    </div>
  </section>
  <slot v-else />
</template>

<style scoped>
.wiki-excerpt {
  overflow-wrap: anywhere;
  line-height: 1.85;
  margin-bottom: 14px;
}
.wiki-excerpt p.star-summary {
  color: #e2e8ef;
  margin: 9px 0;
}
.wiki-more summary {
  cursor: pointer;
  color: var(--gold);
  font-size: 13px;
  padding: 4px 0;
}
.topics {
  margin-left: 10px;
  color: #afc4d9;
  font-size: 12px;
}
.wiki-more:not([open]) .less,
.wiki-more[open] .more,
.wiki-more[open] .topics {
  display: none;
}
.wiki-more[open] summary {
  margin-bottom: 10px;
}
.wiki-credit {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 9px;
  color: #9baec4;
  font-size: 11px;
  line-height: 1.65;
  margin-top: 6px;
}
.wiki-excerpt a {
  color: #acc7df;
  text-underline-offset: 3px;
  text-decoration-color: #acc7df66;
}
.wiki-excerpt a:hover,
.wiki-more summary:hover {
  color: #ffdead;
}
</style>
