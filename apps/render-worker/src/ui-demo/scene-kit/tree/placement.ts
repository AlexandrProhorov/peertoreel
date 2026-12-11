/**
 * Where and how large the content block sits inside the frame.
 *
 * Placement belongs to the frame, not to a form: the same feed can fill the
 * canvas, sit as a half-width block in the middle, or become a third-width
 * object in the lower third. The form still owns its internal structure.
 */

export const FRAME_SCALES = ['full', 'three-quarters', 'two-thirds', 'half', 'third'] as const;
export type FrameScale = (typeof FRAME_SCALES)[number];

export const FRAME_ALIGNS = ['start', 'center', 'end'] as const;
export type FrameAlign = (typeof FRAME_ALIGNS)[number];

export const SCALE_WIDTH: Record<FrameScale, string> = {
  full: '100%',
  'three-quarters': '75%',
  'two-thirds': '66.667%',
  half: '50%',
  third: '33.333%',
};

export function alignSelf(align: FrameAlign): 'flex-start' | 'center' | 'flex-end' {
  switch (align) {
    case 'center':
      return 'center';
    case 'end':
      return 'flex-end';
    default:
      return 'flex-start';
  }
}
