export type Device = 'mobile' | 'desktop';

/** Определение устройства по User-Agent. Планшеты считаем мобильными. */
export function detectDevice(userAgent: string | undefined): Device {
  if (!userAgent) return 'desktop';
  return /Mobi|Android|iPhone|iPad|iPod|Windows Phone|webOS|BlackBerry|IEMobile|Opera Mini/i.test(userAgent)
    ? 'mobile'
    : 'desktop';
}
