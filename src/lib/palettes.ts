/** Each slide has a glow: a few blurred colour blobs bleeding in over near-black. */
export interface Palette {
  accent: string;
  blobs: string[];
  /** Where the glow sits. */
  at: 'top' | 'bottom' | 'both';
}

export const PALETTES = {
  lime: { accent: '#d4f26b', blobs: ['#ff5a4e', '#6f7bff', '#b9f3ff', '#f4fff0', '#5f8a1f'], at: 'top' },
  pink: { accent: '#ffb8e1', blobs: ['#ff4fa3', '#ffb36b', '#7a3cff', '#ffe3f2'], at: 'top' },
  cyan: { accent: '#9fefff', blobs: ['#3b6bff', '#28e0c8', '#e9fbff', '#7a3cff'], at: 'bottom' },
  orange: { accent: '#ffc46b', blobs: ['#ff6a2b', '#ff3d6e', '#ffe07a', '#7d4cff'], at: 'top' },
  lavender: { accent: '#cdbbff', blobs: ['#6a4bff', '#ff6ad5', '#a4f0ff', '#3b2a9a'], at: 'both' },
  mint: { accent: '#a9f5c8', blobs: ['#1fd18b', '#d4f26b', '#4f7dff', '#f5fff9'], at: 'bottom' },
} satisfies Record<string, Palette>;

export type PaletteName = keyof typeof PALETTES;
