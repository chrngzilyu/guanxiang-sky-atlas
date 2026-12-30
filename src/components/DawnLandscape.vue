<script setup lang="ts">
defineProps<{ light: number }>()
</script>
<template>
  <svg class="horizon" viewBox="0 0 1600 300" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="wash" x1="0" x2="0" y1="0" y2="1">
        <stop stop-color="#ffe1bd" stop-opacity="0" />
        <stop offset=".6" stop-color="#ffe1bd" stop-opacity=".35" />
        <stop offset="1" stop-color="#ffb975" stop-opacity="0" />
      </linearGradient>
      <g id="hall" fill="currentColor">
        <path
          d="M-112 0Q-57 -2 -39 -29H39Q57 -2 112 0L106 5H-106Z M-44 -34Q0 -29 44 -34L45 -28H-45Z"
        />
        <path d="M-81 3H81V12H-81Z M-65 10H65V64H-65Z M-81 12h4v52h-4z M77 12h4v52h-4z" />
        <path d="M-108 1l-6 -9 11 8M108 1l6 -9-11 8M-43 -32l-2 -7 8 8M43 -32l2 -7-8 8" />
      </g>
      <g id="tower" fill="currentColor">
        <path d="M-9 -170L0 -204 9 -170Z" />
        <g
          v-for="i of 6"
          :key="i"
          :transform="'translate(0 ' + (-195 + i * 31) + ') scale(' + (0.38 + i * 0.088) + ',.52)'"
        >
          <use href="#hall" />
        </g>
      </g>
    </defs>
    <g :opacity="0.35 + light * 0.4">
      <path
        fill="#564754"
        d="M0 122L97 116 121 118 212 94 235 99 327 91 419 128 478 122 568 138 671 121 702 124 848 88 906 89 924 82 1042 104 1150 99 1190 110 1321 81 1402 94 1447 87 1600 117V300H0Z"
      />
      <path
        fill="#382f40"
        d="M0 113L73 131 121 124 148 125 260 150 327 141 379 159 435 146 476 141 657 172 751 155 796 157 945 126 1009 146 1133 129 1304 168 1500 122 1600 132V300H0Z"
      />
      <path fill="url(#wash)" d="M0 60H1600V215H0Z" />
    </g>
    <g
      color="#302737"
      :opacity="0.65 + 0.18 * light"
      :transform="'translate(' + -3 * light + ' 0)'"
    >
      <use
        v-for="i of 26"
        :key="i"
        href="#hall"
        :transform="
          'translate(' +
          (i * 67 - 38) +
          ' ' +
          (182 + 15 * Math.sin(i * 45)) +
          ') scale(' +
          (0.28 + (i % 3) * 0.09) +
          ')'
        "
      />
      <use href="#tower" transform="translate(934 187) scale(.42 .69)" />
      <use href="#hall" transform="translate(1180 155) scale(.9)" />
      <path fill="currentColor" d="M0 195H1610V300H0Z" />
    </g>
    <g color="#101625" :transform="'translate(' + -9 * light + ' 0)'">
      <use href="#hall" transform="translate(1452 160) scale(1.36)" />
      <use href="#hall" transform="translate(1452 125) scale(1.07)" />
      <use href="#hall" transform="translate(1248 207) scale(.88)" />
      <use href="#hall" transform="translate(235 188) scale(.82)" />
      <use href="#hall" transform="translate(88 210) scale(1.32)" />
      <path fill="currentColor" d="M0 209L541 226 977 216 1268 219 1610 200V300H0Z" />
    </g>
  </svg>
</template>
<style scoped>
.horizon {
  position: absolute;
  inset: auto 0 0;
  width: 100%;
  height: 29%;
  pointer-events: none;
  mask-image: linear-gradient(to bottom, black 70%, transparent);
}
@media (prefers-reduced-motion: reduce) {
  g {
    transform-box: fill-box;
  }
}
</style>
