import { useEffect, useRef, useState } from 'react';
import type { FaceLandmarkerResult, HandLandmarkerResult } from '@mediapipe/tasks-vision';
import { loadFaceLandmarker, loadHandLandmarker } from './mediapipeLoader';
import { createNodDetector, nodPitchProxy } from './nodDetector';
import { createOkStreakDetector, isOkShape } from './okDetector';
import { detectWave, initialWaveState } from './waveDetector';

export type GestureStatus = 'idle' | 'loading' | 'running' | 'denied' | 'error';

export function useGesture(type: 'nod' | 'ok' | 'wave', onSuccess: () => void) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<GestureStatus>('idle');
  const cb = useRef(onSuccess);
  cb.current = onSuccess;

  useEffect(() => {
    let stop = false;
    let raf = 0;
    let stream: MediaStream | null = null;
    const nod = createNodDetector();
    const ok = createOkStreakDetector();
    let wave = initialWaveState();
    let lastDetect = 0;

    (async () => {
      setStatus('loading');
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240 } });
        const video = videoRef.current;
        if (!video || stop) { stream.getTracks().forEach(t => t.stop()); return; } // 卸载/切换竞态：授权晚到时立即关摄像头
        video.srcObject = stream;
        await video.play();
        const landmarker = type === 'nod' ? await loadFaceLandmarker() : await loadHandLandmarker();
        if (stop) return;
        setStatus('running');
        const loop = () => {
          if (stop) return;
          raf = requestAnimationFrame(loop);
          const now = performance.now();
          if (now - lastDetect < 50 || video.readyState < 2) return; // ≤20fps 节流
          lastDetect = now;
          const res = landmarker.detectForVideo(video, now);
          if (type === 'nod') {
            // controller 裁决：landmarker 为联合类型，分支内断言结果类型（brief 原稿直接访问会 TS strict 报错）
            const lm = (res as FaceLandmarkerResult).faceLandmarks?.[0];
            if (lm && nod.feed(nodPitchProxy(lm), now)) cb.current();
          } else if (type === 'wave') {
            const lm = (res as HandLandmarkerResult).landmarks?.[0];
            const r = detectWave(lm ? lm.map(p => [p.x, p.y]) : [], wave, now);
            wave = r.next;
            if (r.detected) cb.current();
          } else {
            const lm = (res as HandLandmarkerResult).landmarks?.[0];
            if (ok.feed(lm ? isOkShape(lm) : false, now)) cb.current();
          }
        };
        loop();
      } catch (e) {
        if (stop) return;
        setStatus((e as DOMException)?.name === 'NotAllowedError' ? 'denied' : 'error');
      }
    })();

    return () => { stop = true; cancelAnimationFrame(raf); stream?.getTracks().forEach(t => t.stop()); };
  }, [type]);

  return { videoRef, status, fallback: status === 'denied' || status === 'error' };
}