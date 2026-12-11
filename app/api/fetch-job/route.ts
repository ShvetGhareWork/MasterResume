import { NextResponse } from "next/server";
import { z } from "zod";

const FetchJobSchema = z.object({
  url: z.string().url("Please enter a valid URL (including https://)."),
});

function htmlToReadableText(html: string): string {
  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ");

  const withLineBreaks = withoutScripts
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|br)\s*>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n");

  const stripped = withLineBreaks.replace(/<[^>]+>/g, " ");

  const decoded = stripped
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");

  return decoded
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .slice(0, 20000);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = FetchJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((i) => i.message).join("; ") },
      { status: 400 }
    );
  }

  const { url } = parsed.data;
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    return NextResponse.json(
      { error: "Only http:// and https:// URLs are supported." },
      { status: 400 }
    );
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);

    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,text/plain",
      },
    });
    clearTimeout(timer);

    if (!res.ok) {
      return NextResponse.json(
        {
          error: `Could not fetch URL (HTTP ${res.status}). Some job boards block automated fetches—paste the job text directly instead.`,
        },
        { status: 422 }
      );
    }

    const contentType = res.headers.get("content-type") ?? "";
    const raw = await res.text();
    const text = contentType.includes("text/plain")
      ? raw.trim().slice(0, 20000)
      : htmlToReadableText(raw);

    if (text.length < 50) {
      return NextResponse.json(
        {
          error:
            "Page returned very little readable text (it may require JavaScript or login). Paste the job description directly.",
        },
        { status: 422 }
      );
    }

    return NextResponse.json({ text });
  } catch (err) {
    const msg =
      err instanceof Error && err.name === "AbortError"
        ? "Request timed out after 12s. Paste the job description directly."
        : err instanceof Error
        ? err.message
        : "Failed to fetch URL.";
    return NextResponse.json({ error: msg }, { status: 422 });
  }
}
