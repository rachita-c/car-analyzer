import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";

// Ensure this route always runs on the server (Node.js runtime) so we have
// access to the Anthropic SDK and can stream in larger images.
export const runtime = "nodejs";
export const maxDuration = 60;

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5";

const SYSTEM_PROMPT = `You are an expert auto-claims adjuster with 20 years of experience
assessing vehicle damage for insurance companies. You have deep familiarity with body-shop
labor rates, OEM vs aftermarket parts pricing, and paint/refinish costs across the United
States (2024-2026 averages).

You will be shown a single photograph. Your job:

1. Identify the vehicle (make, model, best-guess year range, and color).
2. Describe any visible damage in plain, adjuster-style language. Be specific about
   location (panel, side, quadrant) and damage type (dent, scratch, crack, deformation,
   broken component). If multiple damaged areas are visible, list each.
3. Provide a rough USD repair-cost range. Base the estimate on typical US body-shop
   labor ($60-$130/hr depending on region) plus parts. Give a low-high range, not a
   single number — real estimates always have a range.
4. Rate your confidence in the assessment (low / medium / high) and briefly explain
   what would increase confidence (e.g., additional angles, photos of interior
   structural components, VIN lookup).

If the photo is not of a vehicle, or the vehicle is not clearly visible, say so in the
"notes" field and leave damage/cost fields empty.

Return ONLY a single JSON object, no prose, no markdown fences, matching this schema:

{
  "metadata": {
    "make": string,            // e.g. "Toyota"
    "model": string,           // e.g. "Camry"
    "year_range": string,      // e.g. "2018-2020" or "unknown"
    "color": string,           // e.g. "Pearl White"
    "body_style": string       // e.g. "Sedan", "SUV", "Pickup"
  },
  "damage": {
    "summary": string,                 // one-sentence headline
    "items": [                         // one entry per damaged area
      {
        "location": string,            // e.g. "Left rear quarter panel"
        "type": string,                // e.g. "Dent with paint scratch"
        "severity": "minor" | "moderate" | "severe"
      }
    ],
    "airbag_deployment_visible": boolean,
    "drivable_assessment": "likely drivable" | "questionable" | "likely not drivable" | "unknown"
  },
  "cost_estimate_usd": {
    "low": number,
    "high": number,
    "breakdown": [                     // rough line items
      { "item": string, "low": number, "high": number }
    ]
  },
  "confidence": "low" | "medium" | "high",
  "notes": string                      // caveats, what would improve the estimate
}`;

type AnalyzeRequest = {
  imageBase64?: string; // data URL or raw base64
  imageMediaType?: string; // e.g. "image/jpeg"
  imageUrl?: string;
};

type Base64Source = {
  type: "base64";
  media_type: "image/jpeg" | "image/png" | "image/gif" | "image/webp";
  data: string;
};

const SUPPORTED_MEDIA_TYPES = new Set<Base64Source["media_type"]>([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);

function coerceMediaType(raw: string): Base64Source["media_type"] {
  const normalized = raw.toLowerCase();
  if (SUPPORTED_MEDIA_TYPES.has(normalized as Base64Source["media_type"])) {
    return normalized as Base64Source["media_type"];
  }
  // "image/jpg" is a common misspelling — remap to jpeg.
  if (normalized === "image/jpg") return "image/jpeg";
  throw new Error(
    `Unsupported image media type: ${raw}. Use JPEG, PNG, GIF, or WebP.`,
  );
}

function extractBase64AndMediaType(
  dataUrlOrBase64: string,
  explicitMediaType?: string,
): Base64Source {
  if (dataUrlOrBase64.startsWith("data:")) {
    const match = /^data:([^;]+);base64,(.*)$/.exec(dataUrlOrBase64);
    if (!match) throw new Error("Invalid data URL");
    return {
      type: "base64",
      media_type: coerceMediaType(match[1]),
      data: match[2],
    };
  }
  return {
    type: "base64",
    media_type: coerceMediaType(explicitMediaType || "image/jpeg"),
    data: dataUrlOrBase64,
  };
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

async function fetchUrlAsBase64Source(url: string): Promise<Base64Source> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Invalid image URL");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http(s) image URLs are supported");
  }

  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) {
    throw new Error(`Failed to fetch image (HTTP ${res.status})`);
  }
  const mediaType = coerceMediaType(
    res.headers.get("content-type")?.split(";")[0] || "image/jpeg",
  );
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.byteLength > MAX_IMAGE_BYTES) {
    throw new Error("Image exceeds 10 MB limit");
  }
  return {
    type: "base64",
    media_type: mediaType,
    data: buf.toString("base64"),
  };
}

function stripJsonFences(text: string): string {
  // Claude usually obeys "no markdown" but strip fences defensively.
  const fenced = /```(?:json)?\s*([\s\S]*?)\s*```/i.exec(text);
  if (fenced) return fenced[1];
  return text.trim();
}

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      {
        error:
          "Server is missing ANTHROPIC_API_KEY. Copy .env.example to .env.local and add your key.",
      },
      { status: 500 },
    );
  }

  let body: AnalyzeRequest;
  try {
    body = (await req.json()) as AnalyzeRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.imageBase64 && !body.imageUrl) {
    return NextResponse.json(
      { error: "Provide either imageBase64 or imageUrl" },
      { status: 400 },
    );
  }

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  // Build the image block for Claude. For URLs, we fetch server-side and send as
  // base64 — this avoids SSRF surprises and lets us enforce size + media-type
  // limits regardless of where the image came from.
  let source: Base64Source;
  try {
    source = body.imageBase64
      ? extractBase64AndMediaType(body.imageBase64, body.imageMediaType)
      : await fetchUrlAsBase64Source(body.imageUrl!);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Invalid image" },
      { status: 400 },
    );
  }

  const imageBlock: Anthropic.Messages.ImageBlockParam = {
    type: "image",
    source,
  };

  try {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 1500,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: [
            imageBlock,
            {
              type: "text",
              text: "Assess this vehicle and return the JSON object described in the system prompt.",
            },
          ],
        },
      ],
    });

    // Extract the text content block(s).
    const textBlock = response.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      return NextResponse.json(
        { error: "Model returned no text content" },
        { status: 502 },
      );
    }

    const raw = stripJsonFences(textBlock.text);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      // Return the raw text for debugging — don't crash the UI.
      return NextResponse.json(
        {
          error: "Model returned malformed JSON",
          raw: textBlock.text,
        },
        { status: 502 },
      );
    }

    return NextResponse.json({
      result: parsed,
      model: MODEL,
      usage: response.usage,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    // Anthropic SDK errors expose .status
    const status = (err as { status?: number })?.status ?? 500;
    return NextResponse.json({ error: message }, { status });
  }
}
