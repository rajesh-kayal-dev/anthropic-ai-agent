
import Anthropic from "@anthropic-ai/sdk";
import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { tools, runTool } from "./tools.js";

const client = new Anthropic();

const messages: Anthropic.MessageParam[] = [];

async function chat(input: string) {
  messages.push({
    role: "user",
    content: input,
  });

  while (true) {
    const response = await client.messages.create({
      model: "claude-sonnet-5-5",
      max_tokens: 4000,
      system: "You are a helpful job search assistant. Use available tools when needed.",
      tools,
      messages,
    });

    // Save Claude's response
    messages.push({
      role: "assistant",
      content: response.content,
    });

    // If Claude doesn't need a tool, return its answer
    if (response.stop_reason !== "tool_use") {
      const answer = response.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("");

      return answer;
    }

    // Execute requested tools
    const toolResults: Anthropic.ToolResultBlockParam[] = [];

    for (const block of response.content) {
      if (block.type !== "tool_use") continue;

      console.log(`Using tool: ${block.name}`);

      const result = await runTool(block.name);

      toolResults.push({
        type: "tool_result",
        tool_use_id: block.id,
        content: result,
      });
    }

    // Send tool results back to Claude
    messages.push({
      role: "user",
      content: toolResults,
    });
  }
}

const rl = createInterface({
  input: stdin,
  output: stdout,
});

while (true) {
  const input = await rl.question("\nYou: ");

  if (input.trim().toLowerCase() === "exit") break;

  const answer = await chat(input);
  console.log("\nClaude:", answer);
}

rl.close();
