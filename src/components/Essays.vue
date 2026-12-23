<script setup lang="ts">
import { computed, ref, nextTick } from 'vue'
import { chronicles } from '../content/chronicleEssays'
import { essays } from '../content/essays'
const props = defineProps<{ id: string; history?: boolean }>()
const article = computed(() => chronicles[props.id] ?? essays[props.id])
const active = ref(-1)
const room = ref<HTMLElement>()
async function read(i: number) {
  active.value = i
  await nextTick()
  const button = room.value?.querySelector<HTMLButtonElement>('button[aria-expanded=true]')
  if (!button) return
  button.focus({ preventScroll: true })
  const pane = room.value?.parentElement
  if (pane && pane.scrollHeight > pane.clientHeight)
    pane.scrollTop += button.getBoundingClientRect().top - pane.getBoundingClientRect().top - 12
}
</script>
<template>
  <div v-if="article" class="reading-room" ref="room">
    <blockquote v-if="history">
      {{ article.quote }}<cite>{{ article.origin }}</cite>
    </blockquote>
    <div class="try">
      <small>{{ history ? '亲历此景' : '试一试' }}</small
      >{{ article.challenge }}
    </div>
    <template v-for="([title], i) in article.pages" :key="title"
      ><button :aria-expanded="active === i" @click="read(active === i ? -1 : i)">
        <span>0{{ i + 1 }}　{{ title }}</span
        ><span>{{ active === i ? '−' : '＋' }}</span>
      </button>
      <div class="essay" v-if="active === i" :key="active">
        <h4>{{ article.pages[active][0] }}</h4>
        <p v-for="part in article.pages[active].slice(1)" :key="part">{{ part }}</p>
        <button @click="read((active + 1) % article.pages.length)">
          下一节　{{ article.pages[(active + 1) % article.pages.length][0] }} →
        </button>
      </div>
    </template>
    <details>
      <summary>{{ history ? '原文与研究依据' : '数据与计算依据' }}</summary>
      <p>{{ article.sources }}</p>
      <a href="./CREDITS.txt" target="_blank" rel="noopener">查阅资料索引 ↗</a>
    </details>
  </div>
</template>
<style scoped>
.reading-room {
  margin: 20px 0;
  color: #d8e4ef;
  line-height: 1.9;
}
blockquote {
  font: clamp(18px, 1.32vw, 23px) / 1.65 var(--song);
  margin: 14px 0;
  color: #f4d6a4;
}
cite {
  display: block;
  margin: 6px 0;
  font: 12px/2 sans-serif;
  letter-spacing: 0.08em;
  color: #96aabf;
}
.try {
  margin: 18px 0 14px;
  border-left: 2px solid #d2ac71;
  padding: 2px 15px;
  font-size: 14px;
  line-height: 1.75;
  background: linear-gradient(90deg, #9f724217, transparent);
}
.try small {
  display: block;
  color: var(--gold);
  letter-spacing: 0.15em;
}
button,
summary {
  cursor: pointer;
  width: 100%;
  padding: 10px 0;
  color: #d7e1eb;
  text-align: left;
  justify-content: space-between;
  border-bottom: 1px solid #a2c4df27;
}
button[aria-expanded='true'],
button:hover,
summary:hover,
h4 {
  color: var(--gold);
}
h4 {
  font: 22px var(--song);
  margin: 26px 0 12px;
}
p {
  font-size: 15px;
  line-height: 2.08;
  margin: 10px 0 18px;
}
summary {
  font-size: 13px;
  color: #a1b5c9;
}
</style>
