import type { Room } from '../types';

export const PRESET_ROOMS: Room[] = [
  { id: 'bedroom', name: '卧室', icon: 'bed', order: 0 },
  { id: 'living-room', name: '客厅', icon: 'sofa', order: 1 },
  { id: 'kitchen', name: '厨房', icon: 'cook', order: 2 },
  { id: 'bathroom', name: '卫生间', icon: 'drop', order: 3 },
  { id: 'second-bedroom', name: '次卧', icon: 'bed-2', order: 4 },
];
