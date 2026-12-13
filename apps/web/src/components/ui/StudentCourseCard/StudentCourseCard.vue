<template>
  <v-card class="course-card pa-5 rounded-lg w-100 h-100 d-flex flex-column">
    <div class="d-flex align-start ga-3">
      <v-icon class="mdi mdi-school-outline text-primary" />
      <div>
        <span class="text-h6 font-weight-bold">{{ props.course.course }}</span>
        <div class="d-flex flex-wrap ga-2 mt-2">
          <v-chip v-if="campus" size="small" variant="tonal">
            {{ campus }}
          </v-chip>
          <v-chip v-if="shift" size="small" variant="tonal">
            {{ shift }}
          </v-chip>
          <v-chip v-if="props.course.entryPeriod" size="small" variant="tonal">
            Ingresso {{ props.course.entryPeriod }}
          </v-chip>
        </div>
      </div>
    </div>

    <div v-if="props.course.coefficients" class="mt-4">
      <div class="d-flex ga-6">
        <div>
          <p class="text-caption text-medium-emphasis ma-0">CR</p>
          <span class="text-h6">{{
            formatter.formatCoefficient(props.course.coefficients.cr)
          }}</span>
        </div>
        <div>
          <p class="text-caption text-medium-emphasis ma-0">CA</p>
          <span class="text-h6">{{
            formatter.formatCoefficient(props.course.coefficients.ca)
          }}</span>
        </div>
        <div>
          <p class="text-caption text-medium-emphasis ma-0">CP</p>
          <span class="text-h6">{{
            formatter.formatCoefficient(props.course.coefficients.cp)
          }}</span>
        </div>
      </div>
      <p
        v-if="props.course.coefficients.season"
        class="text-caption text-medium-emphasis mt-2 mb-0"
      >
        Último quadrimestre:
        {{ formatSeason(props.course.coefficients.season) }}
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
import type { StudentCourseEntry } from '@next/services';
import { computed } from 'vue';

import { CourseFormatter } from '@/utils/course';
import { formatSeason } from '@/utils/season';

type Props = {
  course: StudentCourseEntry;
};

const props = defineProps<Props>();

const formatter = new CourseFormatter();

const campus = computed(() => formatter.formatCampus(props.course.campus));
const shift = computed(() => formatter.formatShift(props.course.shift));
const sparklinePoints = computed(() =>
  formatter.buildSparklinePoints(props.course.history)
);
</script>
