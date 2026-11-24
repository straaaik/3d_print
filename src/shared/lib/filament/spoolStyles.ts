export type PhysicalSpoolStyle = 'ivory3d' | 'graphite3d' | 'kraft3d';
export const spoolPreviewKey = (style: string, color: string) => `${style}:${color}`;
