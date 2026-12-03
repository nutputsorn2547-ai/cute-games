export interface PomodoroPreset {
  id: string;
  label: string;
  focusMin: number;
  breakMin: number;
}

export const PRESETS: PomodoroPreset[] = [
  { id: '15-5', label: '15 / 5', focusMin: 15, breakMin: 5 },
  { id: '25-5', label: '25 / 5', focusMin: 25, breakMin: 5 },
  { id: '50-10', label: '50 / 10', focusMin: 50, breakMin: 10 },
];

export const CUSTOM_LIMITS = {
  focusMin: { min: 1, max: 180 },
  breakMin: { min: 1, max: 60 },
};

export type FocusActivity = 'typing' | 'reading';

export const FOCUS_ACTIVITIES: { id: FocusActivity; label: string; icon: string }[] = [
  { id: 'typing', label: 'ทำงานคอม', icon: '💻' },
  { id: 'reading', label: 'อ่านหนังสือ', icon: '📖' },
];

export const TASK_NAME_MAX = 60;
export const HISTORY_LIMIT = 500;
