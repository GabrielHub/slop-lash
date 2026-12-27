import { describe, expect, test } from "vite-plus/test";
import { readWav, wavToMp3 } from "./wav-to-mp3";

type Chunk = [id: string, body: Uint8Array, claimedSize?: number];

const ascii = (text: string): Uint8Array => Uint8Array.from(text, (char) => char.charCodeAt(0));

function riff(chunks: Chunk[]): Uint8Array {
  const parts = [ascii("RIFF"), new Uint8Array(4), ascii("WAVE")];
  for (const [id, body, size = body.length] of chunks) {
    parts.push(ascii(id), new Uint8Array(new Uint32Array([size]).buffer), body);
    if (body.length % 2) parts.push(new Uint8Array(1));
  }
  return new Uint8Array(Buffer.concat(parts));
}

function fmt({ format = 1, channels = 1, sampleRate = 24_000, bits = 16 } = {}): Chunk {
  const body = new DataView(new ArrayBuffer(16));
  body.setUint16(0, format, true);
  body.setUint16(2, channels, true);
  body.setUint32(4, sampleRate, true);
  body.setUint32(8, (sampleRate * channels * bits) / 8, true);
  body.setUint16(12, (channels * bits) / 8, true);
  body.setUint16(14, bits, true);
  return ["fmt ", new Uint8Array(body.buffer)];
}

const pcm = (samples: number[]) => new Uint8Array(Int16Array.from(samples).buffer);

const tone = (sampleRate: number, seconds: number) =>
  Array.from({ length: sampleRate * seconds }, (_, index) =>
    Math.round(9000 * Math.sin((2 * Math.PI * 220 * index) / sampleRate)),
  );

const MPEG1 = { rates: [44_100, 48_000, 32_000], frame: 1152, bytesPerSlot: 144 };
const MPEG2 = { rates: [22_050, 24_000, 16_000], frame: 576, bytesPerSlot: 72 };

/** Walks the frame headers, so a corrupt stream fails here. */
function readMp3(mp3: Uint8Array) {
  let samples = 0;
  let sampleRate = 0;
  let mono = true;
  for (let at = 0; at < mp3.length;) {
    expect(mp3[at]).toBe(0xff);
    expect(mp3[at + 1]! & 0xe6).toBe(0xe2); // sync and layer III
    const version = mp3[at + 1]! & 0x08 ? MPEG1 : MPEG2;
    sampleRate = version.rates[(mp3[at + 2]! >> 2) & 3]!;
    mono &&= mp3[at + 3]! >> 6 === 3;
    samples += version.frame;
    const padding = (mp3[at + 2]! >> 1) & 1;
    at += Math.floor((version.bytesPerSlot * 80_000) / sampleRate) + padding;
  }
  return { sampleRate, mono, seconds: samples / sampleRate };
}

describe("readWav", () => {
  test("finds the samples past other chunks, odd-sized ones included", () => {
    const wav = riff([
      ["LIST", ascii("odd")],
      fmt(),
      ["fact", ascii("1234")],
      ["data", pcm([1, -2, 3])],
    ]);
    expect(readWav(wav)).toEqual({ sampleRate: 24_000, samples: Int16Array.from([1, -2, 3]) });
  });

  test("reads from a view into a larger buffer", () => {
    const wav = riff([fmt({ sampleRate: 16_000 }), ["data", pcm([5, 6])]]);
    const padded = new Uint8Array(wav.length + 7);
    padded.set(wav, 7);
    expect(readWav(padded.subarray(7))).toEqual({
      sampleRate: 16_000,
      samples: Int16Array.from([5, 6]),
    });
  });

  test("mixes stereo down", () => {
    const wav = riff([fmt({ channels: 2 }), ["data", pcm([100, 300, -32768, -32768])]]);
    expect(readWav(wav)?.samples).toEqual(Int16Array.from([200, -32768]));
  });

  test("keeps what is there when a streamed header claims more", () => {
    const wav = riff([fmt(), ["data", pcm([1, 2]), 0xffffffff]]);
    expect(readWav(wav)?.samples).toEqual(Int16Array.from([1, 2]));
  });
});

describe("wavToMp3", () => {
  test.each([16_000, 22_050, 24_000, 32_000, 44_100, 48_000])(
    "keeps the length and rate of a %i Hz clip in far fewer bytes",
    (sampleRate) => {
      const wav = riff([fmt({ sampleRate }), ["data", pcm(tone(sampleRate, 2))]]);
      const mp3 = wavToMp3(wav);
      const info = readMp3(mp3);
      expect(info).toMatchObject({ sampleRate, mono: true });
      // The start delay and the last frame's padding, never a cut end.
      expect(info.seconds).toBeGreaterThanOrEqual(2 + 1105 / sampleRate);
      expect(info.seconds).toBeLessThan(2 + (1105 + 2 * 1152) / sampleRate);
      expect(mp3.length).toBeLessThan(wav.length / 3);
    },
  );

  test.each<[string, Uint8Array]>([
    ["nothing", new Uint8Array()],
    ["an MP3", Uint8Array.from([0xff, 0xf3, 0x84, 0xc4, 0, 0, 0, 0, 0, 0, 0, 0])],
    ["a WAV cut off in its header", riff([fmt()]).subarray(0, 24)],
    ["a WAV without samples", riff([fmt(), ["data", pcm([])]])],
    ["samples before their format", riff([["data", pcm([1, 2])], fmt()])],
    ["8-bit PCM", riff([fmt({ bits: 8 }), ["data", pcm([1, 2])]])],
    ["float samples", riff([fmt({ format: 3, bits: 32 }), ["data", pcm([1, 2])]])],
    ["surround sound", riff([fmt({ channels: 6 }), ["data", pcm([1, 2, 3, 4, 5, 6])]])],
    ["a rate MP3 lacks", riff([fmt({ sampleRate: 96_000 }), ["data", pcm([1, 2])]])],
  ])("returns %s unchanged", (_name, audio) => {
    expect(wavToMp3(audio)).toBe(audio);
  });
});
