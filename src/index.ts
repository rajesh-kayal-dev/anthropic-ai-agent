
import Anthropic from "@anthropic-ai/sdk";
import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const client = new Anthropic();

const systemPrompt = `
You are a job hunt assistant.
Help freshers and junior developers in India
find suitable software development jobs.
`;

const messages: Anthropic.MessageParam[] = [];

async function chat(input: string): Promise<string> {
  messages.push({
    role: "user",
    content: input,
  });

  const stream = client.messages.stream({
    model: "claude-sonnet-4-5",
    max_tokens: 1000,
    system: systemPrompt,
    messages,
  });

  stream.on("text", (chunk) => {
    stdout.write(chunk);
  });

  const response = await stream.finalMessage();

  const answer = response.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");

  messages.push({
    role: "assistant",
    content: answer,
  });

  return answer;
}

const rl = createInterface({
  input: stdin,
  output: stdout,
});

while (true) {
  const input = await rl.question("\nYou: ");

  if (input.trim().toLowerCase() === "exit") {
    break;
  }

  stdout.write("\nClaude: ");

  await chat(input);

  stdout.write("\n");
}

rl.close();
