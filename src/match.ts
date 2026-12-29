import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod/v4";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { parseResume } from "./resume.js";

type Profile = Awaited<ReturnType<typeof parseResume>>;

const client = new Anthropic();

export const matchSchema = z.object({
  score: z.number().int().min(0).max(100),
  matching_skills: z.array(z.string()),
  missing_skills: z.array(z.string()),
  reason: z.string(),
});

export type Match = z.infer<typeof matchSchema>;

const scoringRules = `
You are a strict job-resume matching evaluator.

Compare the candidate profile with the job requirements.

Scoring:
90-100: Excellent match. Nearly all required skills and experience match.
70-89: Good match. Most required skills match, with a few gaps.
50-69: Partial match. Some relevant skills match, but important gaps exist.
0-49: Weak match. Many required skills or experience are missing.

Rules:
- Use only skills and experience explicitly present in the profile and job.
- Never assume the candidate knows a skill.
- Do not give a high score just because the job title matches.
- Consider required experience as well as technical skills.
- List skills the candidate has under matching_skills.
- List job requirements missing from the profile under missing_skills.
- Keep the reason short and specific.
`;

export async function scoreJob(
  profile: Profile,
  jobText: string
): Promise<Match> {
  const response = await client.messages.parse({
    model: "claude-sonnet-5-5",
    max_tokens: 1000,
    system: scoringRules,
    messages: [
      {
        role: "user",
        content: `
Candidate profile:
${JSON.stringify(profile, null, 2)}

Job details:
${jobText}

Compare them and return the matching score.
        `,
      },
    ],
    output_config: {
      format: zodOutputFormat(matchSchema),
    },
  });

  if (!response.parsed_output) {
    throw new Error("Could not score this job. Please try again.");
  }

  return response.parsed_output;
}