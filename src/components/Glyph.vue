<script setup lang="ts">
defineProps<{ name: string }>()
const shapes: Record<string, string> = {
  sound: 'M3 9H7L13 4V20L7 15H3Z M16 8Q20 12 16 16M19 5Q26 12 19 19',
  mute: 'M3 9H7L13 4V20L7 15H3Z M17 10L22 15M22 10L17 15',
  natural: 'M12 2Q12 12 22 12Q12 12 12 22Q12 12 2 12Q12 12 12 2M19 2v5M16.5 4.5h5',
  modern:
    'M4 15l6-10 5 12 6-8M5.5 16a1.5 1.5 0 1 0-3 0a1.5 1.5 0 1 0 3 0M11.5 5a1.5 1.5 0 1 0-3 0a1.5 1.5 0 1 0 3 0M16.5 18a1.5 1.5 0 1 0-3 0a1.5 1.5 0 1 0 3 0M22.5 8a1.5 1.5 0 1 0-3 0a1.5 1.5 0 1 0 3 0',
  chinese: 'M2 9q6-1 10-6 4 5 10 6H2m3 4h14M3 20h18M7 13v7m10-7v7m-5-7v7',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  fullscreen: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  place: 'M19 10q0 5-7 12Q5 15 5 10a7 7 0 1 1 14 0m-4.5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  lens: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 3v18M6 12h4m4 0h4',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.5',
  cross: 'M5 5l14 14M19 5 5 19',
  mist: 'M2 10q5-6 10-2t10-2M2 15q5-6 10-2t10-2M5 19q4-4 8-1t7-2',
  center: 'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0M12 2v6m0 8v6M2 12h6m8 0h6',
  play: 'M6 3l14 9L6 21Z',
  pause: 'M8 4v16m8-16v16',
  back: 'M20 6l-8 6 8 6M12 6l-8 6 8 6',
  next: 'M4 6l8 6-8 6M12 6l8 6-8 6',
  reset: 'M3 5v6h6M3 11a9 9 0 1 1 2 7M12 7v5l4 2',
  arrow: 'M3 12h18m-6-6 6 6-6 6',
  planet: 'M5 13a7.2 7.2 0 1 1 2.1 4.1M6 11C-6 21 9 20 19 11Q26 4 18 6',
  science: 'M12 3v18M3 12h18M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0',
  hide: 'M3 3l18 18M8 5Q16 2 22 12l-3 4M5 7l-3 5q6 9 15 6M9 9a4 4 0 0 0 6 6',
}
</script>
<template>
  <svg
    width="19"
    height="19"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.45"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="shapes[name]" />
  </svg>
</template>
