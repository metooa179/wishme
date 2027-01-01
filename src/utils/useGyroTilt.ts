import { useCallback, useEffect, useRef, useState } from 'react';

export type GyroStatus = 'idle' | 'active' | 'denied' | 'unsupported';

interface DeviceOrientationEventWithPermission extends DeviceOrientationEvent {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

interface UseGyroTiltOptions {
  /** Clamp normalized horizontal/vertical range in degrees (default gamma ±28°, beta ±26°). */
  maxGamma?: number;
  maxBeta?: number;
  /** Default neutral beta angle (upright hand-held phone tilt ~45°). */
  neutralBeta?: number;
}

/**
 * Reusable hands-free phone gyroscope tilt hook.
 * Supports standard Android/mobile DeviceOrientationEvent plus iOS 13+ permission prompts.
 * Stores live normalized tilt (-1..1) in a ref for zero-GC 60fps requestAnimationFrame loops.
 */
export function useGyroTilt(options: UseGyroTiltOptions = {}) {
  const { maxGamma = 28, maxBeta = 26, neutralBeta = 45 } = options;
  const [status, setStatus] = useState<GyroStatus>('idle');
  const [notice, setNotice] = useState<string | null>(null);
  const enabledRef = useRef(false);
  const tiltRef = useRef<{ x: number; y: number; hasReading: boolean }>({
    x: 0,
    y: 0,
    hasReading: false,
  });
  const baseBetaRef = useRef<number | null>(null);
  const baseGammaRef = useRef<number | null>(null);

  const stop = useCallback(() => {
    enabledRef.current = false;
    tiltRef.current.x = 0;
    tiltRef.current.y = 0;
    tiltRef.current.hasReading = false;
    baseBetaRef.current = null;
    baseGammaRef.current = null;
    setStatus('idle');
    setNotice(null);
  }, []);

  const recenter = useCallback(() => {
    baseBetaRef.current = null;
    baseGammaRef.current = null;
    tiltRef.current.x = 0;
    tiltRef.current.y = 0;
  }, []);

  const start = useCallback(async (isHi: boolean): Promise<boolean> => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setStatus('unsupported');
      setNotice(
        isHi
          ? 'इस डिवाइस में गायरो सेंसर नहीं मिला — माउस या ड्रैग से 3D घुमाएँ।'
          : 'No gyro sensor detected — hover or drag to tilt in 3D.'
      );
      return false;
    }

    try {
      const ctor = window.DeviceOrientationEvent as unknown as DeviceOrientationEventWithPermission;
      if (typeof ctor.requestPermission === 'function') {
        const permission = await ctor.requestPermission();
        if (permission !== 'granted') {
          setStatus('denied');
          setNotice(
            isHi
              ? 'गायरो अनुमति नहीं मिली — ड्रैग से 3D गहराई देखें।'
              : 'Motion permission denied — drag to tilt in 3D.'
          );
          return false;
        }
      }
      baseBetaRef.current = null;
      baseGammaRef.current = null;
      enabledRef.current = true;
      setStatus('active');
      setNotice(null);
      return true;
    } catch {
      setStatus('denied');
      setNotice(
        isHi
          ? 'गायरो शुरू नहीं हो सका — ड्रैग से 3D घुमाएँ।'
          : 'Could not enable gyroscope — drag to tilt in 3D.'
      );
      return false;
    }
  }, []);

  const toggle = useCallback(
    async (isHi: boolean) => {
      if (enabledRef.current) {
        stop();
        return false;
      }
      return start(isHi);
    },
    [start, stop]
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return;

    const handleOrientationChange = () => {
      baseBetaRef.current = null;
      baseGammaRef.current = null;
      tiltRef.current.x = 0;
      tiltRef.current.y = 0;
    };

    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (!enabledRef.current) return;
      if (e.gamma === null || e.beta === null) return;

      const angle =
        window.screen?.orientation?.angle ??
        (typeof (window as Window & { orientation?: number }).orientation === 'number'
          ? (window as Window & { orientation?: number }).orientation!
          : window.innerWidth > window.innerHeight
            ? 90
            : 0);

      // Map device gamma/beta into screen-relative horizontal/vertical axes
      let screenH = e.gamma;
      let screenV = e.beta;
      if (angle === 90) {
        screenH = e.beta;
        screenV = -e.gamma;
      } else if (angle === -90 || angle === 270) {
        screenH = -e.beta;
        screenV = e.gamma;
      } else if (angle === 180) {
        screenH = -e.gamma;
        screenV = -e.beta;
      }

      // Auto-calibrate to the user's comfortable holding angle on the first reading
      if (baseGammaRef.current === null || baseBetaRef.current === null) {
        baseGammaRef.current = screenH;
        baseBetaRef.current = screenV || neutralBeta;
      }

      const dH = screenH - baseGammaRef.current;
      const dV = screenV - baseBetaRef.current;
      const nx = Math.max(-1, Math.min(1, dH / maxGamma));
      const ny = Math.max(-1, Math.min(1, dV / maxBeta));

      tiltRef.current.x = nx;
      tiltRef.current.y = ny;
      tiltRef.current.hasReading = true;
    };

    window.addEventListener('orientationchange', handleOrientationChange);
    window.addEventListener('deviceorientation', handleOrientation, true);
    return () => {
      window.removeEventListener('orientationchange', handleOrientationChange);
      window.removeEventListener('deviceorientation', handleOrientation, true);
    };
  }, [maxBeta, maxGamma, neutralBeta]);

  return {
    status,
    active: status === 'active',
    notice,
    tiltRef,
    start,
    stop,
    toggle,
    recenter,
  };
}
