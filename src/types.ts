/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface WordSubtitle {
  id: string; // Unique ID for key tracking and rendering
  word: string;
  start: number; // in seconds
  end: number; // in seconds
  isStressed: boolean; // highlighted or stressed (tônica)
}

export type FontStyle = 'sans' | 'serif' | 'mono' | 'display' | 'playful';

export type TextCase = 'normal' | 'uppercase' | 'lowercase';

export type TextAlignment = 'left' | 'center' | 'right';

export type AnimationEffect = 'none' | 'pop' | 'fade' | 'bounce' | 'slide-highlight';

export interface SubtitleConfig {
  fontFamily: FontStyle;
  fontSize: number; // in px
  fontWeight: '300' | '400' | '600' | '800';
  color: string; // Hex color for normal words
  highlightColor: string; // Hex color for active spoken word
  stressedColor: string; // Hex color for stressed (tônica) word
  stressedScale: number; // Scale multiplier for stressed words (e.g. 1.2)
  wordsPerScreen: number; // Max words shown at once (1 to 10)
  animationEffect: AnimationEffect;
  textCase: TextCase;
  textAlign: TextAlignment;
  backgroundColor: string; // Hex background (transparent in export, but customizable preview)
  showShadow: boolean;
  shadowColor: string;
  strokeWidth: number; // Outline stroke width in pixels (0 to 5)
  strokeColor: string; // Hex outline color
}

export const FONT_MAP: Record<FontStyle, string> = {
  sans: 'Inter, system-ui, sans-serif',
  serif: 'Playfair Display, Georgia, serif',
  mono: 'JetBrains Mono, Fira Code, monospace',
  display: 'Space Grotesk, Outfit, sans-serif',
  playful: 'Fredoka, Quicksand, sans-serif',
};

export const DEFAULT_CONFIG: SubtitleConfig = {
  fontFamily: 'display',
  fontSize: 40,
  fontWeight: '800',
  color: '#FFFFFF',
  highlightColor: '#FBBF24', // Yellow 400
  stressedColor: '#EF4444', // Red 500
  stressedScale: 1.25,
  wordsPerScreen: 3,
  animationEffect: 'pop',
  textCase: 'uppercase',
  textAlign: 'center',
  backgroundColor: '#0F172A', // Slate 900 for editor preview
  showShadow: true,
  shadowColor: '#000000',
  strokeWidth: 2,
  strokeColor: '#000000',
};
