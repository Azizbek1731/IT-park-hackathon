"use client";

import type { HandLandmarker, HandLandmarkerResult, PoseLandmarker } from "@mediapipe/tasks-vision";
import { useCallback, useEffect, useRef, useState } from "react";
import type { BodyPart } from "@/db/schema";
import { drawBody, type Overlay } from "./draw";
import type { BodyMeasure } from "./exercises";
import type { BodyFrame, Landmarks, Side } from "./measure";

export type BodyTrackerStatus = "idle" | "loading" | "ready" | "error";

/**
 * Google's own copies of the MediaPipe models (pose 5.8 MB, hands 7.8 MB), kept
 * in the browser cache. Only the model is fetched: the video stays on the device.
 */
const MODELS = "https://storage.googleapis.com/mediapipe-models";
const POSE_MODEL = `${MODELS}/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`;
const HAND_MODEL = `${MODELS}/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`;

type Detector = { kind: "pose"; model: PoseLandmarker } | { kind: "hand"; model: HandLandmarker };
const detectors: Partial<Record<Detector["kind"], Promise<Detector>>> = {};

/** Loads each model once per page; the GPU is tried first, the CPU works everywhere. */
function loadDetector(part: BodyPart): Promise<Detector> {
  const kind = part === "hand" ? "hand" : "pose";
  detectors[kind] ??= (async (): Promise<Detector> => {
    const { FilesetResolver, HandLandmarker, PoseLandmarker } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    const create = async (delegate: "GPU" | "CPU"): Promise<Detector> =>
      kind === "pose"
        ? { kind, model: await PoseLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: POSE_MODEL, delegate }, runningMode: "VIDEO", numPoses: 1 }) }
        : { kind, model: await HandLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: HAND_MODEL, delegate }, runningMode: "VIDEO", numHands: 2 }) };
    try {
      return await create("GPU");
    } catch {
      return await create("CPU");
    }
  })().catch((error) => {
    delete detectors[kind];
    throw error;
  });
  return detectors[kind];
}

/** Starts the download while the patient is still reading the instructions. */
export const preloadBodyModel = (part: BodyPart) => void loadDetector(part).catch(() => {});

/**
 * Sorts detected hands into the patient's left and right. With both in view their
 * position decides: the camera picture is not mirrored, so the patient's left hand
 * is on its right half. A single hand is told by MediaPipe's handedness, which
 * names the person's own hand in a picture that is not mirrored.
 */
function splitHands(result: HandLandmarkerResult): BodyFrame["hands"] {
  const found: Landmarks[] = result.landmarks.map((image, i) => ({ image, world: result.worldLandmarks[i] }));
  if (found.length >= 2) {
    const [a, b] = found;
    return a.image[0].x > b.image[0].x ? { left: a, right: b } : { left: b, right: a };
  }
  const hands: Record<Side, Landmarks | null> = { left: null, right: null };
  if (found.length === 1) hands[result.handedness[0]?.[0]?.categoryName === "Left" ? "left" : "right"] = found[0];
  return hands;
}

/** Gets each frame, returns what to write over the picture. */
export type BodyFrameHandler = (frame: BodyFrame, now: number) => { measure: BodyMeasure; overlay: Overlay | null };

/** Camera + on-device pose or hand tracking. Video never leaves the browser: only joint positions reach `onFrame`. */
export function useBodyTracker(onFrame: BodyFrameHandler) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<BodyTrackerStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const onFrameRef = useRef(onFrame);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  /** Grows with every start and stop, so a start still waiting for the camera knows it was cancelled. */
  const attemptRef = useRef(0);

  useEffect(() => {
    onFrameRef.current = onFrame;
  }, [onFrame]);

  const stop = useCallback(() => {
    attemptRef.current += 1;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setStatus("idle");
  }, []);

  useEffect(() => stop, [stop]);

  const start = useCallback(async (part: BodyPart) => {
    const attempt = ++attemptRef.current;
    const cancelled = () => attempt !== attemptRef.current;
    setStatus("loading");
    setError(null);
    const camera = (async () =>
      navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      }))();
    let stream: MediaStream;
    let detector: Detector;
    try {
      [stream, detector] = await Promise.all([camera, loadDetector(part)]);
    } catch (e) {
      // The camera may have opened although the model failed: turn its light off again.
      void camera.then((s) => s.getTracks().forEach((t) => t.stop()), () => {});
      if (cancelled()) return false;
      const denied = e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError");
      setError(denied
        ? "Kameraga ruxsat berilmadi. Brauzer sozlamalarida kamerani yoqing."
        : "Kamera yoki harakat modelini ishga tushirib boʻlmadi. Internetni tekshirib, sahifani yangilang.");
      setStatus("error");
      return false;
    }
    // Stopped, or the page was left, while the camera and model were loading: release the camera.
    if (cancelled()) {
      stream.getTracks().forEach((t) => t.stop());
      return false;
    }

    streamRef.current = stream;
    const video = videoRef.current!;
    video.srcObject = stream;
    await video.play().catch(() => {});
    // A stop() during play() has already released the stream.
    if (cancelled()) return false;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d");

    let lastTime = -1;
    const loop = () => {
      if (video.readyState >= 2 && video.videoWidth && video.currentTime !== lastTime) {
        lastTime = video.currentTime;
        const now = performance.now();
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }
        const frame: BodyFrame = { pose: null, hands: { left: null, right: null }, aspect: video.videoWidth / video.videoHeight };
        if (detector.kind === "pose") {
          const r = detector.model.detectForVideo(video, now);
          if (r.landmarks[0]) frame.pose = { image: r.landmarks[0], world: r.worldLandmarks[0] };
        } else {
          frame.hands = splitHands(detector.model.detectForVideo(video, now));
        }
        const shown = onFrameRef.current(frame, now);
        if (ctx) drawBody(ctx, part, shown.measure, frame, shown.overlay);
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    setStatus("ready");
    return true;
  }, []);

  return { videoRef, canvasRef, status, error, start, stop };
}
