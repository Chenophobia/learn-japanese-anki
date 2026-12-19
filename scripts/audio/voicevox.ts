export type AudioQuery = {
  kana: string;
  speedScale: number;
  prePhonemeLength: number;
  [key: string]: unknown;
};

type SpeakerEntry = { name: string; styles: Array<{ id: number }> };

export async function fetchSpeakerName(baseUrl: string, speaker: number): Promise<string> {
  const res = await fetch(`${baseUrl}/speakers`);
  if (!res.ok) throw new Error(`VOICEVOX /speakers failed: ${res.status}`);
  const speakers = (await res.json()) as SpeakerEntry[];
  for (const entry of speakers) {
    if (entry.styles.some((style) => style.id === speaker)) return entry.name;
  }
  throw new Error(`VOICEVOX has no speaker with style id ${speaker}`);
}

export async function fetchAudioQuery(
  baseUrl: string,
  text: string,
  speaker: number,
): Promise<AudioQuery> {
  const url = `${baseUrl}/audio_query?text=${encodeURIComponent(text)}&speaker=${speaker}`;
  const res = await fetch(url, { method: "POST" });
  if (!res.ok) throw new Error(`VOICEVOX /audio_query failed: ${res.status}`);
  const query = (await res.json()) as Partial<AudioQuery> | null;
  if (typeof query?.kana !== "string") {
    throw new Error(`VOICEVOX /audio_query gave no reading (kana) for "${text}"`);
  }
  return query as AudioQuery;
}

export async function fetchSynthesis(
  baseUrl: string,
  query: AudioQuery,
  speaker: number,
): Promise<Buffer> {
  const res = await fetch(`${baseUrl}/synthesis?speaker=${speaker}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(query),
  });
  if (!res.ok) throw new Error(`VOICEVOX /synthesis failed: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

export async function probeEngine(baseUrl: string): Promise<boolean> {
  try {
    const res = await fetch(`${baseUrl}/speakers`);
    return res.ok;
  } catch {
    return false;
  }
}
