import Anthropic from "@anthropic-ai/sdk";
import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import mammoth from "mammoth";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

const client = new Anthropic();

// 1. Resume data structure
const profileSchema = z.object({
  name: z.string(),
  experienceYears: z.number(),
  role: z.string(),
  skills: z.array(z.string()),
  location: z.string(),
});

export type Profile = z.infer<typeof profileSchema>;

// 2. Read different resume formats
async function readResume(filePath: string) {
  const ext = path.extname(filePath).toLowerCase();

  if (ext === ".pdf") {
    const buffer = await readFile(filePath);

    return {
      type: "document" as const,
      source: {
        type: "base64" as const,
        media_type: "application/pdf" as const,
        data: buffer.toString("base64"),
      },
    };
  }

  if (ext === ".docx") {
    const result = await mammoth.extractRawText({ path: filePath });

    return {
      type: "text" as const,
      text: result.value,
    };
  }

  // For .txt and other plain-text files
  const text = await readFile(filePath, "utf-8");

  return {
    type: "text" as const,
    text,
  };
}

// 3. Extract structured profile using Claude
export async function parseResume(filePath: string): Promise<Profile> {
  const resume = await readResume(filePath);

  const response = await client.messages.parse({
    model: "claude-sonnet-5-5",
    max_tokens: 1500,
    messages: [
      {
        role: "user",
        content: [
          resume,
          {
            type: "text",
            text: "Extract the candidate's profile from this resume. Do not invent missing information. Use 0 for unknown experience and an empty string for unknown text fields.",
          },
        ],
      },
    ],
    output_config: {
      format: zodOutputFormat(profileSchema),
    },
  });

  if (response.parsed_output === null) {
    return {
      name: "",
      experienceYears: 0,
      role: "",
      skills: [],
      location: "",
    } as Profile;
  }

  return response.parsed_output;
}
