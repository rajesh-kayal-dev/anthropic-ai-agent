
import Anthropic from "@anthropic-ai/sdk";
import type { Profile } from "./resume.js";

const anthropic = new Anthropic();

interface JobInfo {
    title: string;
    company: string;
    location?: string | null;
    skills?: string[];
    matching_skills?: string[];
    missing_skills?: string[];
}

const DRAFT_RULES = `
You write short job application messages for freshers and junior developers.

Follow these rules strictly:

1. Write between 80 and 100 words.
2. Do not include a subject line.
3. Use simple words and short sentences.
4. Use only facts from the candidate's profile.
5. Never invent skills, projects or years of experience.
6. Never claim a skill listed under missing_skills.
7. Mention only 1 or 2 skills from matching_skills.
8. Keep the message professional and natural.
9. Do not make unsupported claims.
10. Return only the application message. No explanation.
`;

export async function writeDraft(
    profile: Profile,
    jobInfo: JobInfo
): Promise<string> {
    const response = await anthropic.messages.create({
        model: process.env.ANTHROPIC_MODEL!,
        max_tokens: 300,
        system: DRAFT_RULES,
        messages: [
            {
                role: "user",
                content: `
Candidate Profile:
${JSON.stringify(profile, null, 2)}

Job Information:
${JSON.stringify(jobInfo, null, 2)}

Write the application message for this job.
                `,
            },
        ],
    });

    const textBlock = response.content.find(
        (block) => block.type === "text"
    );

    if (!textBlock || textBlock.type !== "text") {
        throw new Error("No draft came back from Claude.");
    }

    return textBlock.text.trim();
}
