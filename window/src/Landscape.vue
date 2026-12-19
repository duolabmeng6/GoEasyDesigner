<template>
  <svg
    class="kit-landscape"
    :class="'art-' + art"
    viewBox="0 0 960 320"
    preserveAspectRatio="xMidYMid slice"
    role="img"
    aria-label="群山与湖泊"
  >
    <defs>
      <linearGradient :id="uid + 'sky'" x1="0" y1="0" x2=".18" y2="1">
        <stop stop-color="var(--sky)" />
        <stop offset=".54" stop-color="var(--haze)" />
        <stop offset="1" stop-color="var(--pink)" />
      </linearGradient>
      <radialGradient :id="uid + 'glow'">
        <stop stop-color="#fff4c4" stop-opacity=".92" />
        <stop offset=".46" stop-color="#ffd7a2" stop-opacity=".44" />
        <stop offset="1" stop-color="#ffbc93" stop-opacity="0" />
      </radialGradient>
      <linearGradient :id="uid + 'lake'" x1="0" y1="0" x2=".2" y2="1">
        <stop stop-color="var(--pink)" />
        <stop offset=".25" stop-color="var(--haze)" />
        <stop offset="1" stop-color="var(--lake)" />
      </linearGradient>
      <linearGradient :id="uid + 'far'">
        <stop stop-color="var(--ridge)" />
        <stop offset=".59" stop-color="var(--dusk)" />
        <stop offset="1" stop-color="var(--ridge)" />
      </linearGradient>
      <linearGradient :id="uid + 'hill'" x1="0" y1="1" x2=".9" y2=".2">
        <stop stop-color="var(--mid)" />
        <stop offset=".98" stop-color="var(--ridge)" />
      </linearGradient>
      <path
        :id="uid + 'pine'"
        d="M0 0l-3-20 -8 2 6-10 -9 3 8-15 -6 2 8-17 -5 2L0-84 8-55 6-54 12-37 6-40 14-24 6-28 12-17 3-19 2 0z"
      />
    </defs>
    <g>
      <rect width="960" height="320" :fill="url('sky')" />
      <ellipse
        cx="584"
        cy="144"
        rx="334"
        ry="224"
        :fill="url('glow')"
        :opacity="art === 'night' ? 0.24 : 1"
      />
      <circle cx="586" cy="128" r="46" fill="#fff8db" />
      <g fill="#fff8f4" opacity=".52">
        <path d="M127 76q21-10 62-9 26-20 67-9 11 8 40 7l70 11zM654 82q18-7 43-6 27-15 61-6l79 12z" />
        <path d="M326 95q50-7 69-5 27-16 63-2l50 7zM60 112q41-10 82-5l54 5z" />
      </g>
      <path
        d="M0 159L95 113 140 124 251 73 345 154 390 123 414 127 462 103 529 144 548 138 590 159 651 121 677 130 736 98 809 149 960 84V216H0Z"
        :fill="url('far')"
      />
      <path
        d="M148 123L251 73 311 124 274 102 287 119 249 91 224 110 230 96 193 120 204 106Z M401 130L462 103 505 131 467 117 473 124 445 117Z M694 119L736 98 782 129 748 114 724 116 729 108Z"
        fill="#fff3eb"
        opacity=".7"
      />
      <path
        d="M0 89q97 20 196 78l77-29 26 3 46-14q102 66 221 70l120-41q52-19 86-12L960 94v122H0z"
        fill="var(--ridge)"
        opacity=".82"
      />
      <path d="M0 82q67 4 157 64 64 39 93 34 92-15 153 13 48 12 110 18H0Z" :fill="url('hill')" />
      <path
        d="M519 211q90-11 146-36 22-11 59-9 41 3 115-39 51-30 121-43v130z"
        fill="var(--mid)"
        opacity=".8"
      />
      <rect y="210" width="960" height="110" :fill="url('lake')" />
      <g fill="#fff5df" opacity=".82">
        <path
          d="M517 210h145l-48 4 20 3-91-1 35-3zM535 220h92l-48 3zM559 227h61l-6 2h-66zM576 235l31-2-10 4zM520 240h73l-42 2zM568 250l75-2-36 3z"
        />
        <path d="M287 243h134l-56 2zM642 266h124l-47 3zM471 279h108l-48 2zM374 257h65l-19 2z" />
      </g>
      <path
        d="M0 116q70 4 145 57 76 30 154 30l90 16-389 9zM960 110q-71 25-111 65l-32 7-71 30-72 12h286Z"
        fill="var(--deep)"
        opacity=".8"
      />
      <path
        d="M0 171l84 20 55 25 88 4 61 11 46 6-114 7 80 8-300 61zM960 153l-84 45-45 12-59 17-24 6 68 3 144 18Z"
        fill="var(--mid)"
      />
      <g fill="var(--deep)">
        <path
          d="M0 183q78 47 158 57l64 25 117 12 65 24 112 19H0ZM960 203q-22 21-97 38l-67 35-58 4-96 40h318z"
        />
        <use v-for="n in 22" :key="'l' + n" :href="'#' + uid + 'pine'" :transform="pine(n, false)" />
        <use v-for="n in 16" :key="'r' + n" :href="'#' + uid + 'pine'" :transform="pine(n, true)" />
      </g>
      <path d="M0 265q101-14 199 25l90 9 64 21H0ZM767 320q100-39 193-66v66Z" fill="var(--ink)" />
      <g stroke="var(--deep)" stroke-linecap="round" fill="none" opacity=".8">
        <path
          d="M438 59q10 0 14 6 3-9 14-11M476 40q7 0 10 4 3-6 11-7M498 69q6 0 9 4 2-6 10-7"
          stroke-width="2.8"
        />
      </g>
    </g>
  </svg>
</template>

<script setup>
import {useId} from 'vue'
defineProps(['art'])
const uid = 'mountain-' + useId()
const url = name => 'url(#' + uid + name + ')'
function pine(n, right) {
  const step = n * (right ? 13 : 14)
  const x = right ? 965 - step : step - 8
  const y = (right ? 209 : 198) + step * (right ? 0.38 : 0.31)
  const scale = (1.3 - n * 0.049) * (0.57 + Math.sin(n * 11) * 0.37)
  return `translate(${x} ${y}) scale(${scale})`
}
</script>

<style>
.kit-landscape {
  width: 100%;
  height: 100%;
  display: block;
  overflow: hidden;
}
.art-morning {
  --sky: #759bed;
  --haze: #eac6e1;
  --pink: #ffd5b9;
  --lake: #779fe7;
  --dusk: #edaaa9;
  --ridge: #9891d5;
  --mid: #646fbd;
  --deep: #354b96;
  --ink: #213768;
}
.art-night {
  --sky: #142453;
  --haze: #514e98;
  --pink: #ce8db4;
  --lake: #404890;
  --dusk: #967fb5;
  --ridge: #6459a3;
  --mid: #354d88;
  --deep: #1d315e;
  --ink: #0d1c3b;
}
.art-forest {
  --sky: #6bbad2;
  --haze: #c3e2da;
  --pink: #ffebb8;
  --lake: #49a9b6;
  --dusk: #b7bd93;
  --ridge: #7db0ad;
  --mid: #418592;
  --deep: #1a5665;
  --ink: #103744;
}
</style>
