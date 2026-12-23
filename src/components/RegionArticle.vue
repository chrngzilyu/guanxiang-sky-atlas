<script setup lang="ts">
import WikiExcerpt from './WikiExcerpt.vue'
import { wiki } from '../astro/wiki'
import { computed } from 'vue'
import { regionBook } from '../astro/regionBook'
import type { RecordsByHip } from '../astro/records'
import type { Group, Membership } from '../astro/membership'
import { label, type Star } from '../domain/types'
const props = defineProps<{
  leaf: number
  group: Group
  index: Membership
  records: RecordsByHip
}>()
const emit = defineEmits<{ read: [g: Group]; member: [s: Star] }>()
const a = computed(() => regionBook(props.group, props.index, props.records))
</script>
<template>
  <div v-show="leaf === 0">
    <small v-if="group.chinese && a.district && a.district !== group.title">{{ a.district }}</small>
    <WikiExcerpt :subject="group.id">
      <p class="star-summary">{{ a.intro }}</p>
    </WikiExcerpt>
  </div>
  <section class="reader" v-show="leaf === 1">
    <section v-if="a.intro && (wiki[group.id]?.lead || !a.sections.length)">
      <p>{{ a.intro }}</p>
    </section>
    <section v-for="item in a.sections" :key="item.title">
      <h3>{{ item.title }}</h3>
      <p>{{ item.text }}</p>
    </section>
    <details class="star-facts sources">
      <summary>资料出处</summary>
      <p v-for="s in a.sources" :key="s">{{ s }}</p>
    </details>
  </section>
  <section class="reader" v-show="leaf === 2">
    <h3>{{ group.chinese ? '主星' : '图中星点' }} · {{ a.anchors.length }}</h3>
    <div class="index-links">
      <button v-for="s in a.anchors" :key="s.id" @click="emit('member', s)">{{ label(s) }}</button>
    </div>
    <details v-if="a.others.length" class="star-facts">
      <summary>
        {{ group.chinese ? '增星及其他成员' : '天区内其他恒星' }} · {{ a.others.length }}
      </summary>
      <div class="index-links">
        <button v-for="s in a.others" :key="s.id" @click="emit('member', s)">{{ label(s) }}</button>
      </div>
    </details>
    <template v-if="a.objects.length"
      ><h3>深空寻踪</h3>
      <p v-for="o in a.objects" :key="o.id" class="deep-spot">
        {{ o.id }}　{{ o.kind }}<small>与{{ o.near }}相隔 {{ o.distance }}°</small>
      </p>
    </template>
    <template v-if="a.links.length">
      <h3>关联星区</h3>
      <div class="index-links">
        <button v-for="g in a.links" :key="g.id" @click="emit('read', g)">{{ g.title }}</button>
      </div>
    </template>
  </section>
</template>
