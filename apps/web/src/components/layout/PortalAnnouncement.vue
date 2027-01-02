<template>
  <div class="portal-announcement">
    <a
      :href="announcement.href"
      target="_blank"
      rel="noopener"
      class="announcement-link"
      :inert="offscreen"
    >
      <span class="announcement-content">
        <span v-if="announcement.imageSrc" class="announcement-art">
          <img :src="announcement.imageSrc" alt="" width="42" height="48" />
        </span>
        <span class="announcement-copy">
          <strong>{{ announcement.title }}</strong>
          <span
            v-if="announcement.description"
            class="announcement-description"
          >
            {{ announcement.description }}
            <span
              v-if="announcement.desktopDetail"
              class="announcement-desktop-detail"
            >
              {{ announcement.desktopDetail }}
            </span>
          </span>
        </span>
        <span class="announcement-action">
          <span class="announcement-action-label">
            {{ announcement.actionLabel }}
          </span>
          <v-icon
            class="announcement-arrow"
            icon="mdi-arrow-right"
            size="16"
            aria-hidden="true"
          />
        </span>
        <span class="d-sr-only"> (abre em nova aba)</span>
      </span>
    </a>
  </div>
</template>

<script setup lang="ts">
import type { PortalAnnouncementConfig } from '@/config/portalAnnouncement';

defineProps<{
  announcement: PortalAnnouncementConfig;
  offscreen: boolean;
}>();
</script>

<style scoped>
.portal-announcement {
  height: var(--portal-announcement-height);
  flex: none;
  background: linear-gradient(108deg, #102b54, #1c4d86 52%, #143769);
}

.v-theme--dark .portal-announcement {
  background: linear-gradient(108deg, #0c1e3a, #193b67 52%, #10284a);
}

.announcement-link {
  display: flex;
  width: 100%;
  height: 100%;
  padding-inline: 12px;
  color: #fff;
  text-decoration: none;
}

.announcement-content {
  display: flex;
  width: fit-content;
  max-width: 100%;
  align-items: center;
  gap: 14px;
  margin-inline: auto;
}

.announcement-art {
  display: grid;
  width: 48px;
  flex: none;
  place-items: center;
  background: radial-gradient(circle, #79b8e580 0%, transparent 70%);
}

.announcement-art img {
  display: block;
  object-fit: contain;
  transform: rotate(-8deg);
}

.announcement-copy {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 14px;
  font-size: 0.9375rem;
  line-height: 1.15;
}

.announcement-description,
.announcement-desktop-detail {
  color: #d4e6fa;
  font-size: 0.75rem;
}

.announcement-action {
  display: inline-flex;
  min-height: 34px;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding-inline: 12px;
  border-radius: 7px;
  background: #bcebdd;
  color: #123f38;
  font-size: 0.75rem;
  font-weight: 700;
  white-space: nowrap;
}

.announcement-action-label {
  font-size: inherit;
}

.announcement-action:hover {
  background: #daf5ed;
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .announcement-arrow {
    transition: transform 160ms ease-out;
  }

  .announcement-action:hover .announcement-arrow {
    transform: translateX(3px);
  }
}

.announcement-link:focus-visible {
  outline: 2px solid #bcebdd;
  outline-offset: -3px;
}

@media (max-width: 600px) {
  .announcement-content {
    gap: 8px;
  }

  .announcement-action {
    width: 34px;
    padding-inline: 0;
  }

  .announcement-action-label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}

@media (max-width: 480px) {
  .announcement-desktop-detail {
    display: none;
  }
}
</style>
