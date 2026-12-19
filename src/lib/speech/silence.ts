/**
 * Speech models invent words when they get silence ("Oʻzbek tilidagi nutq.",
 * random names). A recording with no audible voice is rejected before it is sent,
 * so a silent attempt is never scored or saved.
 */

const FRAME_MS = 20;
/** Frame loudness (RMS, full scale = 1) that counts as voice: about −40 dBFS. */
const VOICE_RMS = 0.01;
/** How much voiced audio a recording needs: one short syllable. */
const MIN_VOICED_MS = 120;

/** Reads 16-bit PCM from a WAV file; null if it is not one (then the check is skipped). */
function readPcm16(wav: ArrayBuffer): { samples: Int16Array; sampleRate: number; channels: number } | null {
  const view = new DataView(wav);
  if (wav.byteLength < 44 || view.getUint32(0, false) !== 0x52494646 || view.getUint32(8, false) !== 0x57415645) return null;
  let offset = 12;
  let sampleRate = 0;
  let channels = 1;
  let bits = 0;
  while (offset + 8 <= wav.byteLength) {
    const id = view.getUint32(offset, false);
    const size = view.getUint32(offset + 4, true);
    if (id === 0x666d7420) {
      // "fmt "
      channels = view.getUint16(offset + 10, true);
      sampleRate = view.getUint32(offset + 12, true);
      bits = view.getUint16(offset + 22, true);
    } else if (id === 0x64617461) {
      // "data"
      if (bits !== 16 || !sampleRate) return null;
      const length = Math.min(size, wav.byteLength - offset - 8) >> 1;
      return { samples: new Int16Array(wav.slice(offset + 8, offset + 8 + length * 2)), sampleRate, channels };
    }
    offset += 8 + size + (size & 1);
  }
  return null;
}

/** True if the recording has at least a syllable of audible voice (or cannot be checked). */
export function hasVoice(wav: ArrayBuffer): boolean {
  const pcm = readPcm16(wav);
  if (!pcm) return true;
  const frame = Math.max(1, Math.round((pcm.sampleRate * FRAME_MS) / 1000)) * pcm.channels;
  let voicedFrames = 0;
  for (let start = 0; start + frame <= pcm.samples.length; start += frame) {
    let sum = 0;
    for (let i = start; i < start + frame; i++) {
      const s = pcm.samples[i] / 32768;
      sum += s * s;
    }
    if (Math.sqrt(sum / frame) >= VOICE_RMS && ++voicedFrames * FRAME_MS >= MIN_VOICED_MS) return true;
  }
  return false;
}
