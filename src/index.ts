import Anthropic from "@anthropic-ai/sdk";
import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { tools, runTool, type ToolInput } from "./tools.js";

const client = new Anthropic();

const messages: Anthropic.MessageParam[] = [];

async function chat(input: string) {
  // Add user message to conversation history
  messages.push({
    role: "user",
    content: input,
  });

  while (true) {
    const response = await client.messages.create({
      model: "claude-sonnet-5-5",
      max_tokens: 4000,
      system:
        "You are a helpful job search assistant. Use available tools when needed. Always provide clear and simple responses.",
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

      console.log(`\nUsing tool: ${block.name}`);

      let result: string;
      let isError = false;

      try {
        // Execute the tool with Claude's input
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

      // Store tool result
      toolResults.push({
        type: "tool_result",
        tool_use_id: block.id,
        content: result,
        is_error: isError,
      });
    }

    // Send tool results back to Claude
    messages.push({
      role: "user",
      content: toolResults,
    });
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

    if (!input.trim()) continue;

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
