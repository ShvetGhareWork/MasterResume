import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { z } from "zod";
import { MasterResumeSchema } from "@/lib/schema";
import { runTailorAgent } from "@/lib/agent/run";

const TailorRequestSchema = z.object({
  jobText: z.string().min(20, "Job posting text must be at least 20 characters."),
  company: z.string().optional(),
  role: z.string().optional(),
  maxBullets: z.number().int().min(4).max(20).optional(),
  stream: z.boolean().optional(),
});

const MASTER_RESUME_PATH = path.join(process.cwd(), "data", "master-resume.json");

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsedReq = TailorRequestSchema.safeParse(body);
  if (!parsedReq.success) {
    return NextResponse.json(
      {
        error: parsedReq.error.issues.map((i) => i.message).join("; "),
      },
      { status: 400 }
    );
  }

  const { jobText, company, role, maxBullets, stream } = parsedReq.data;

  let master;
  try {
    const rawMaster = await fs.readFile(MASTER_RESUME_PATH, "utf8");
    master = MasterResumeSchema.parse(JSON.parse(rawMaster));
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to read master-resume.json";
    return NextResponse.json({ error: msg }, { status: 500 });
  }

  if (!stream) {
    try {
      const result = await runTailorAgent(jobText, master, {
        company,
        role,
        maxBullets,
      });
      return NextResponse.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Agent execution failed.";
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  }

  const encoder = new TextEncoder();
  const readable = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => {
        controller.enqueue(encoder.encode(JSON.stringify(payload) + "\n"));
      };

      try {
        const result = await runTailorAgent(jobText, master, {
          company,
          role,
          maxBullets,
          onProgress: (entry) => send({ type: "progress", entry }),
        });
        send({ type: "result", data: result });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Agent execution failed.";
        send({ type: "error", error: msg });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(readable, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
