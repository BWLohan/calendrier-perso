// Secours IA : quand l'analyse locale ne comprend pas la phrase, on demande à Gemini.
// La clé reste dans le navigateur de cet appareil (localStorage) : elle n'est jamais dans le code.

const KEY_STORE = 'gemini-key';
const MODEL_STORE = 'gemini-model';
// À vérifier dans la liste des modèles Google avant usage ; modifiable dans les réglages.
const DEFAULT_MODEL = 'gemini-3.6-flash';

export function getGeminiSettings() {
  return {
    key: localStorage.getItem(KEY_STORE) || '',
    model: localStorage.getItem(MODEL_STORE) || DEFAULT_MODEL,
  };
}

export function saveGeminiSettings(key, model) {
  if (key) localStorage.setItem(KEY_STORE, key);
  localStorage.setItem(MODEL_STORE, model || DEFAULT_MODEL);
}

// today : « YYYY-MM-DD ». Renvoie le même format que parseFrench.
export async function parseWithGemini(text, today) {
  const { key, model } = getGeminiSettings();
  const prompt = `Tu extrais un rendez-vous d'une phrase en français.
Aujourd'hui : ${today} (format YYYY-MM-DD).
Réponds uniquement en JSON avec les champs : title (texte), date (YYYY-MM-DD), start (HH:MM ou chaîne vide), end (HH:MM ou chaîne vide).
Phrase : """${text}"""`;

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json' },
    }),
  });
  if (!res.ok) throw new Error(`erreur ${res.status}`);

  const json = await res.json();
  const raw = json.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const data = JSON.parse(raw);

  const [y, m, d] = String(data.date || '').split('-').map(Number);
  const day = new Date(y, m - 1, d);
  if (Number.isNaN(day.getTime())) throw new Error('date non reconnue');

  return {
    title: String(data.title || '').trim(),
    day,
    startTime: /^\d{2}:\d{2}$/.test(data.start || '') ? data.start : '',
    endTime: /^\d{2}:\d{2}$/.test(data.end || '') ? data.end : '',
    understood: true,
  };
}
