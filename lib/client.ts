import { createClient } from "@supabase/supabase-js";
import { id } from "./model";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const db = url && key ? createClient(url, key) : null;
export async function ask(
  kind: string,
  text: string,
  image?: string,
  consent = false,
) {
  if (!db)
    throw Error(
      "AI needs a connected account. Manual logging is available in preview.",
    );
  const token = (await db.auth.getSession()).data.session?.access_token;
  const r = await fetch("/api/ai", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      kind,
      text,
      image,
      profile: selectedProfile(),
      consent,
    }),
  });
  if (!r.ok) {
    const errors: Record<number, string> = {
      400: "Check your text or selected file.",
      401: "Sign in to use AI.",
      403: "Check your profile and AI permissions.",
      409: "Your insight is being prepared. Try again shortly.",
      413: "Choose a smaller file.",
      429: "Daily AI or retry limit reached. Try again tomorrow.",
    };
    throw Error(
      errors[r.status] ?? "AI is unavailable. Try again later or log manually.",
    );
  }
  return r.json();
}
export async function jpeg(file: File) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1100 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = img.width * scale;
  canvas.height = img.height * scale;
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return canvas.toDataURL("image/jpeg", 0.78);
}
export async function pdf(file: File) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
  } as any);
  const doc = await task.promise;
  if (doc.numPages > 10) throw Error("Select a routine up to 10 pages.");
  const result = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i);
    const text = (await p.getTextContent()).items
      .map((x: any) => x.str)
      .join(" ");
    if (text.trim().length > 35) result.push({ text });
    else {
      const canvas = document.createElement("canvas");
      const viewport = p.getViewport({
        scale: 1150 / p.getViewport({ scale: 1 }).width,
      });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await p.render({ canvas, viewport } as any);
      const doc = await task.promise;
      result.push({ text: "", image: canvas.toDataURL("image/jpeg", 0.75) });
    }
  }
  await task.destroy();
  return result;
}
export async function storePhoto(src: string) {
  if (!db) return src;
  const path =
    (selectedProfile() || (await db.auth.getUser()).data.user!.id) +
    "/" +
    id() +
    ".jpg";
  const { error } = await db.storage
    .from("meals")
    .upload(path, await (await fetch(src)).blob(), {
      cacheControl: "0",
      contentType: "image/jpeg",
    });
  if (error) throw error;
  return path;
}

export async function googleAvailable() {
  if (!url || !key) return false;
  try {
    const res = await fetch(url + "/auth/v1/settings", {
      headers: { apikey: key },
    });
    return res.ok && (await res.json()).external?.google === true;
  } catch {
    return false;
  }
}

export async function profileCall(
  action: string,
  args: Record<string, unknown> = {},
) {
  if (!db) throw Error("Sign in to use family profiles.");
  const { data, error } = await db.rpc("op_profile", {
    action,
    args: { ...args, nutritionBeta: 1 },
  });
  if (error) throw Error(error.message);
  return data;
}
export function selectedProfile() {
  return sessionStorage.getItem("op-dependent") || undefined;
}
