import { Mp3Encoder } from "@breezystack/lamejs";

/** The how-to-play voice-overs' bitrate (scripts/tutorials/voice.ts): about a fifth of 24 kHz PCM. */
const KBPS = 80;
/** The MPEG-1 and MPEG-2 rates; the lower MPEG-2.5 ones cannot carry 80 kbps. */
const MP3_SAMPLE_RATES = new Set([16_000, 22_050, 24_000, 32_000, 44_100, 48_000]);
/** The encoder's own frame, so its buffer never overflows. */
const CHUNK_SAMPLES = 1152;
const PCM_FORMAT = 1;

interface MonoPcm {
  sampleRate: number;
  samples: Int16Array;
}

/** A WAV's samples, stereo mixed down, or null unless it is 16-bit PCM with one or two channels. */
export function readWav(bytes: Uint8Array): MonoPcm | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 12 || tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;

  let format: { channels: number; sampleRate: number } | null = null;
  for (let at = 12; at + 8 <= bytes.length;) {
    const id = tag(at);
    const size = view.getUint32(at + 4, true);
    const body = at + 8;
    if (id === "fmt ") {
      if (size < 16 || body + 16 > bytes.length) return null;
      const channels = view.getUint16(body + 2, true);
      if (view.getUint16(body, true) !== PCM_FORMAT || view.getUint16(body + 14, true) !== 16) {
        return null;
      }
      if (channels !== 1 && channels !== 2) return null;
      format = { channels, sampleRate: view.getUint32(body + 4, true) };
    } else if (id === "data") {
      if (!format) return null;
      // A streamed WAV can claim more data than it holds.
      const length = Math.min(size, bytes.length - body);
      const { channels, sampleRate } = format;
      const samples = new Int16Array(Math.floor(length / (2 * channels)));
      for (let index = 0; index < samples.length; index++) {
        const first = body + index * 2 * channels;
        const left = view.getInt16(first, true);
        samples[index] = channels === 1 ? left : (left + view.getInt16(first + 2, true)) >> 1;
      }
      return { sampleRate, samples };
    }
    // Chunks are padded to an even length.
    at = body + size + (size % 2);
  }
  return null;
}

/** A spoken WAV as a mono MP3 at its own sample rate. Audio it cannot read comes back unchanged. */
export function wavToMp3(audio: Uint8Array): Uint8Array {
  const pcm = readWav(audio);
  if (!pcm || pcm.samples.length === 0 || !MP3_SAMPLE_RATES.has(pcm.sampleRate)) return audio;

  const encoder = new Mp3Encoder(1, pcm.sampleRate, KBPS);
  const chunks: Uint8Array[] = [];
  for (let index = 0; index < pcm.samples.length; index += CHUNK_SAMPLES) {
    chunks.push(encoder.encodeBuffer(pcm.samples.subarray(index, index + CHUNK_SAMPLES)));
  }
  chunks.push(encoder.flush());

  const mp3 = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    mp3.set(chunk, offset);
    offset += chunk.length;
  }
  return mp3;
}
