export type PortalAnnouncementConfig = {
  title: string;
  description?: string;
  desktopDetail?: string;
  imageSrc?: string;
  href: string;
  actionLabel: string;
};

// Set to null when there is no active announcement.
export const portalAnnouncement: PortalAnnouncementConfig | null = {
  title: 'Camiseta do Next',
  description: '30 peças numeradas',
  desktopDetail: 'em apoio ao Nexus',
  imageSrc: '/temp/assets/camiseta-miniatura.webp',
  href: '/camiseta',
  actionLabel: 'Ver edição',
};
