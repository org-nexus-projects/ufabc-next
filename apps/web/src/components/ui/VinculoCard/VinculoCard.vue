<template>
  <v-card class="vinculo-card pa-5 rounded-lg w-100 h-100 d-flex flex-column">
    <div class="d-flex align-start ga-3">
      <v-icon class="mdi mdi-school-outline text-primary" />
      <div>
        <span class="text-h6 font-weight-bold">{{ props.vinculo.course }}</span>
        <div class="d-flex flex-wrap ga-2 mt-2">
          <v-chip v-if="campus" size="small" variant="tonal">
            {{ campus }}
          </v-chip>
          <v-chip v-if="shift" size="small" variant="tonal">
            {{ shift }}
          </v-chip>
          <v-chip v-if="props.vinculo.entryPeriod" size="small" variant="tonal">
            Ingresso {{ props.vinculo.entryPeriod }}
          </v-chip>
        </div>
      </div>
    </div>

    <div v-if="props.vinculo.coefficients" class="mt-4">
      <div class="d-flex ga-6">
        <div>
          <p class="text-caption text-medium-emphasis ma-0">CR</p>
          <span class="text-h6">{{ formatNumber(props.vinculo.coefficients.cr) }}</span>
        </div>
        <div>
          <p class="text-caption text-medium-emphasis ma-0">CA</p>
          <span class="text-h6">{{ formatNumber(props.vinculo.coefficients.ca) }}</span>
        </div>
        <div>
          <p class="text-caption text-medium-emphasis ma-0">CP</p>
          <span class="text-h6">{{ formatNumber(props.vinculo.coefficients.cp) }}</span>
        </div>
      </div>
      <p v-if="props.vinculo.coefficients.season" class="text-caption text-medium-emphasis mt-2 mb-0">
        Último quadrimestre: {{ formatSeason(props.vinculo.coefficients.season) }}
      </p>
    </div>
    <p v-else class="text-body-2 text-medium-emphasis mt-4">
      Histórico ainda não coletado para este vínculo.
    </p>

    <div v-if="sparklinePoints" class="mt-auto pt-4">
      <p class="text-caption text-medium-emphasis ma-0">CR por quadrimestre</p>
      <svg
        aria-label="Histórico de CR do vínculo"
        class="w-100"
        height="28"
        preserveAspectRatio="none"
        role="img"
        viewBox="0 0 100 28"
      >
        <polyline
          fill="none"
          points="0,28 100,28"
          stroke="currentColor"
          stroke-opacity="0.15"
          stroke-width="1"
        />
        <polyline
          fill="none"
          points="sparklinePoints"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
        />
      </svg>
    </div>
  </v-card>
</template>

<script setup lang="ts">
import type { StudentVinculo } from '@next/services';
import { computed } from 'vue';

import { formatSeason } from '@/utils/season';
import { buildSparklinePoints, formatCampus, formatShift } from '@/utils/vinculo';

type Props = {
  vinculo: StudentVinculo;
};

const props = defineProps<Props>();

const campus = computed(() => formatCampus(props.vinculo.campus));
const shift = computed(() => formatShift(props.vinculo.shift));
const sparklinePoints = computed(() => buildSparklinePoints(props.vinculo.history));

const formatNumber = (value: number | null) => {
  if (value === null || value === undefined) {
    return '-';
  }
  return value.toFixed(2);
};
</script>
