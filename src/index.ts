
import Anthropic from "@anthropic-ai/sdk";
import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

import {
  tools,
  runTool,
  type ToolInput,
} from "./tools.js";

const client = new Anthropic();

const messages: Anthropic.MessageParam[] = [];

const today = new Date().toISOString().split("T")[0];

const systemPrompt = `
You are a Job Hunter Assistant for freshers and junior developers in India.

Today's date: ${today}

Your responsibilities:
- Help users find relevant jobs.
- Read and understand the user's resume.
- Search real job listings using web_search.
- Open job pages using web_fetch.
- Compare job requirements with the user's resume.
- Save relevant jobs using save_job.
- Help users track job applications.

Rules:
1. Read the resume before matching jobs with the user's profile.
2. Search for fresher, junior and entry-level opportunities.
3. Prefer recently posted job listings.
4. Verify job details using web_fetch whenever possible.
5. Never invent job listings or company details.
6. Save only relevant and verified jobs when requested.
7. Explain why a job matches the user's skills.
8. Never claim a job is recently posted without checking its date.
9. Never invent a job application URL.
10. Only help with job hunting, resumes and job applications.
11. Politely refuse unrelated requests.
`;

async function chat(input: string): Promise<string> {
  messages.push({
    role: "user",
    content: input,
  });

  while (true) {
    const response = await client.messages.create({
      model: "claude-sonnet-5-5",
      max_tokens: 4000,
      system: systemPrompt,
      tools,
      messages,
    });

    // Save Claude's response
    messages.push({
      role: "assistant",
      content: response.content,
    });

    // Log server-side tools
    for (const block of response.content) {
      if (block.type === "server_tool_use") {
        console.log(`\nUsing server tool: ${block.name}`);
        console.log("Input:", block.input);
      }
    }

    // Anthropic needs another turn to finish server-side work
    if (response.stop_reason === "pause_turn") {
      continue;
    }

    // Execute our custom tools
    if (response.stop_reason === "tool_use") {
      const toolResults: Anthropic.ToolResultBlockParam[] = [];

      for (const block of response.content) {
        if (block.type !== "tool_use") {
          continue;
        }

        console.log(`\nUsing custom tool: ${block.name}`);
        console.log("Input:", block.input);

        let result: string;
        let isError = false;

        try {
          result = await runTool(
            block.name,
            block.input as ToolInput
          );
        } catch (error) {
          isError = true;

          result =
            error instanceof Error
              ? error.message
              : "Something went wrong";
        }

        toolResults.push({
          type: "tool_result",
          tool_use_id: block.id,
          content: result,
          is_error: isError,
        });
      }

      // Send custom tool results back to Claude
      messages.push({
        role: "user",
        content: toolResults,
      });

      continue;
    }

    // Return final answer
    const answer = response.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("");

    return answer;
  }
}

// Terminal interface
const rl = createInterface({
  input: stdin,
  output: stdout,
});

try {
  while (true) {
    const input = await rl.question("\nYou: ");

    if (input.trim().toLowerCase() === "exit") {
      break;
    }

    if (!input.trim()) {
      continue;
    }

    try {
      const answer = await chat(input);

      console.log("\nClaude:", answer);
    } catch (error) {
      console.error(
        "\nError:",
        error instanceof Error ? error.message : error
      );
    }
  }
} finally {
  rl.close();
}
