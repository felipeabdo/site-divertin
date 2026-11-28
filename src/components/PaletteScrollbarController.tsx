'use client';

import { useEffect } from 'react';
import { useSiteTheme } from '@/components/auth/SiteExperienceProvider';

const SECTION_SELECTOR = [
  '.site-page > section',
  '.site-page > footer',
  'main > section',
  '.divertin-settings-container > section',
  '[data-scrollbar-section]',
  '[data-carnival-section]',
].join(', ');

const FALLBACK_PALETTE = ['#B94F8A', '#A74712', '#367D68', '#3D75B8', '#F2CD64'];
const PALETTE_VARIABLES = [
  '--color-divertin-rosa',
  '--color-divertin-laranja-escuro',
  '--color-divertin-verde',
  '--color-divertin-azul',
  '--color-divertin-amarelo',
];

function parseColor(color: string): [number, number, number] | null {
  const hex = color.match(/^#([\da-f]{3}|[\da-f]{6})$/i);
  if (hex) {
    const value = hex[1].length === 3
      ? hex[1].split('').map((part) => part + part).join('')
      : hex[1];
    return [
      Number.parseInt(value.slice(0, 2), 16),
      Number.parseInt(value.slice(2, 4), 16),
      Number.parseInt(value.slice(4, 6), 16),
    ];
  }

  const rgb = color.match(/^rgba?\(([^)]+)\)$/i);
  if (!rgb) return null;
  const channels = rgb[1].split(/[\s,\/]+/).filter(Boolean).slice(0, 3).map(Number);
  return channels.length === 3 && channels.every(Number.isFinite)
    ? [channels[0], channels[1], channels[2]]
    : null;
}

function luminance([red, green, blue]: [number, number, number]): number {
  const linear = [red, green, blue].map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function withAccessibleContrast(color: string): string {
  let rgb = parseColor(color);
  if (!rgb) return color;

  const ink: [number, number, number] = [63, 53, 68];
  const whiteLuminance = 1;
  const ratio = () => {
    const value = luminance(rgb!);
    return (whiteLuminance + 0.05) / (value + 0.05);
  };

  // Escurece apenas tons sazonais muito claros, mantendo a cor da paleta reconhecível.
  for (let step = 0; step < 40 && ratio() < 3; step += 1) {
    rgb = rgb.map((channel, index) => channel * 0.94 + ink[index] * 0.06) as [number, number, number];
  }

  return `rgb(${rgb.map((channel) => Math.round(channel)).join(' ')})`;
}

function readPalette(): string[] {
  const styles = getComputedStyle(document.documentElement);
  const values = PALETTE_VARIABLES.map((name) => styles.getPropertyValue(name).trim());
  return (values.every(Boolean) ? values : FALLBACK_PALETTE).map(withAccessibleContrast);
}

export default function PaletteScrollbarController() {
  const { settings } = useSiteTheme();

  useEffect(() => {
    const root = document.documentElement;

    if (settings.scrollbar !== 'colorida') {
      delete root.dataset.scrollbar;
      root.style.removeProperty('--divertin-scrollbar-color');
      return;
    }

    root.dataset.scrollbar = 'colorida';

    let sections: HTMLElement[] = [];
    let palette = readPalette();
    let frame = 0;

    const refreshSections = () => {
      const matches = Array.from(document.querySelectorAll<HTMLElement>(SECTION_SELECTOR));
      sections = matches.filter((section) => {
        // Mantém apenas seções externas, evitando que blocos aninhados disputem a cor.
        return !section.parentElement?.closest('section, footer');
      });
      palette = readPalette();
    };

    const updateActiveColor = () => {
      frame = 0;
      if (sections.length === 0) {
        root.style.setProperty('--divertin-scrollbar-color', palette[0] || FALLBACK_PALETTE[0]);
        return;
      }

      const anchor = Math.max(1, window.innerHeight * 0.46);
      let activeSection = sections[0];
      let nearestDistance = Number.POSITIVE_INFINITY;

      for (const section of sections) {
        const rect = section.getBoundingClientRect();
        if (rect.top <= anchor && rect.bottom >= anchor) {
          activeSection = section;
          nearestDistance = 0;
          break;
        }

        const distance = rect.top > anchor ? rect.top - anchor : anchor - rect.bottom;
        if (distance < nearestDistance) {
          nearestDistance = distance;
          activeSection = section;
        }
      }

      const sectionIndex = Math.max(0, sections.indexOf(activeSection));
      const explicitColor = activeSection.dataset.scrollbarColor?.trim();
      const color = explicitColor || palette[sectionIndex % palette.length] || FALLBACK_PALETTE[sectionIndex % FALLBACK_PALETTE.length];
      root.style.setProperty('--divertin-scrollbar-color', color);
    };

    const scheduleUpdate = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(updateActiveColor);
    };

    refreshSections();
    updateActiveColor();

    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    // O App Router troca o conteúdo sem recarregar o documento; observamos novas páginas/seções.
    const pageObserver = new MutationObserver(() => {
      refreshSections();
      scheduleUpdate();
    });
    pageObserver.observe(document.body, { childList: true, subtree: true });

    return () => {
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      pageObserver.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
      delete root.dataset.scrollbar;
      root.style.removeProperty('--divertin-scrollbar-color');
    };
  }, [settings.scrollbar, settings.theme]);

  return null;
}
