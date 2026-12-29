import { parseResume } from "./resume.js";

const filePath = process.argv[2];

if (!filePath) {
  throw new Error("Please provide a resume file path.");
}

const profile = await parseResume(filePath);

console.log("Extracted Profile:");
console.log(JSON.stringify(profile, null, 2));
