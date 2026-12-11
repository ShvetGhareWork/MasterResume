import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { MasterResumeSchema } from "@/lib/schema";

const MASTER_RESUME_PATH = path.join(process.cwd(), "data", "master-resume.json");

export async function GET() {
  try {
    const raw = await fs.readFile(MASTER_RESUME_PATH, "utf8");
    const parsed = MasterResumeSchema.parse(JSON.parse(raw));
    return NextResponse.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load master resume.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const parsed = MasterResumeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          issues: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
        },
        { status: 400 }
      );
    }

    await fs.writeFile(
      MASTER_RESUME_PATH,
      JSON.stringify(parsed.data, null, 2) + "\n",
      "utf8"
    );
    return NextResponse.json(parsed.data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save master resume.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
