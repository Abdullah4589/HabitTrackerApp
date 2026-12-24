import {
  concentricRadius,
  DarkPalette,
  getThemeColors,
  LightPalette,
  resolveThemeMode,
} from '../src/theme';

describe('theme resolution', () => {
  test('explicit light and dark modes ignore the system color scheme', () => {
    expect(resolveThemeMode('light', 'dark')).toBe('light');
    expect(resolveThemeMode('dark', 'light')).toBe('dark');
    expect(getThemeColors('light', 'dark')).toBe(LightPalette);
    expect(getThemeColors('dark', 'light')).toBe(DarkPalette);
  });

  test('system mode follows the device color scheme and falls back to light', () => {
    expect(resolveThemeMode('system', 'dark')).toBe('dark');
    expect(resolveThemeMode('system', 'light')).toBe('light');
    expect(resolveThemeMode('system', null)).toBe('light');
    expect(resolveThemeMode('system', undefined)).toBe('light');

    expect(getThemeColors('system', 'dark')).toBe(DarkPalette);
    expect(getThemeColors('system', 'light')).toBe(LightPalette);
    expect(getThemeColors('system', null)).toBe(LightPalette);
  });

  test('concentricRadius preserves outer - padding with a minimum floor of 4', () => {
    expect(concentricRadius(28, 6)).toBe(22);
    expect(concentricRadius(24, 12)).toBe(12);
    expect(concentricRadius(10, 12)).toBe(4);
  });
});
