import Anthropic from "@anthropic-ai/sdk";
import { parseResume } from "./resume.js";

export const tools: Anthropic.Tool[] = [
  {
    name: "read_resume",
    description:
      "Read the user's resume and return their name, experience, target role, skills and location.",
    input_schema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
];

export async function runTool(name: string): Promise<string> {
  if (name === "read_resume") {
    const profile = await parseResume("./resume.pdf");
    return JSON.stringify(profile);
  }

  return "No matching tool found.";
}
