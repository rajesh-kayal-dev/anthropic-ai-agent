import Anthropic from "@anthropic-ai/sdk";
import "dotenv/config";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

const client = new Anthropic();

// 1. Define the expected output structure
const jobSchema = z.object({
  title: z.string(),
  company: z.string(),
  location: z.string(),
  workMode: z.string(),

  experience: z.object({
    minYears: z.number(),
    maxYears: z.number(),
  }),

  salary: z.object({
    min: z.number(),
    max: z.number(),
    currency: z.string(),
  }).nullable(),

  requiredSkills: z.array(z.string()),
  goodToHaveSkills: z.array(z.string()),
});

// 2. Sample job description
const jobPost = `
Frontend Developer - React at PixelCard.

Location: Bangalore
Work mode: Hybrid, 3 days office
Experience: 1-3 years
Salary: 6-10 LPA

Required skills: React, TypeScript, Redux.
Good to have: Tailwind CSS, REST APIs.
`;

// 3. Ask Claude to extract job details
const response = await client.messages.parse({
  model: "claude-sonnet-5-5",
  max_tokens: 1500,
  messages: [
    {
      role: "user",
      content: `Extract job details from this job post:\n${jobPost}`,
    },
  ],
  output_config: {
    format: zodOutputFormat(jobSchema),
  },
});

// 4. Get structured data
const job = response.parsed_output;

console.log(JSON.stringify(job, null, 2));