
import Anthropic from "@anthropic-ai/sdk";
import { supabase } from "./db.js";
import { parseResume } from "./resume.js";

export type ToolInput = {
  title?: string;
  company?: string;
  location?: string;
  url?: string;
  skills?: string[];
  status?: "saved" | "applied" | "interview" | "rejected";
  id?: number;
};

// Tools Claude can call
export const tools: Anthropic.Tool[] = [
  {
    name: "read_resume",
    description: "Read the user's resume and get their profile details.",
    input_schema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "save_job",
    description: "Save a job to the user's job tracker.",
    input_schema: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "Job title, like React Developer",
        },
        company: {
          type: "string",
          description: "Company name",
        },
        location: {
          type: "string",
          description: "Job location",
        },
        url: {
          type: "string",
          description: "Link to the job, if available",
        },
        skills: {
          type: "array",
          items: { type: "string" },
          description: "Skills required for the job",
        },
      },
      required: ["title", "company"],
    },
  },
  {
    name: "list_jobs",
    description: "List saved jobs. Optionally filter jobs by status.",
    input_schema: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: ["saved", "applied", "interview", "rejected"],
          description: "Filter jobs by their current status",
        },
      },
      required: [],
    },
  },
  {
    name: "update_job_status",
    description: "Update the status of a saved job using its ID.",
    input_schema: {
      type: "object",
      properties: {
        id: {
          type: "integer",
          description: "ID of the job to update",
        },
        status: {
          type: "string",
          enum: ["saved", "applied", "interview", "rejected"],
          description: "New status of the job",
        },
      },
      required: ["id", "status"],
    },
  },
];

// Execute the requested tool
export async function runTool(
  name: string,
  input: ToolInput = {}
): Promise<string> {
  if (name === "read_resume") {
    const resume = await parseResume("./resume.pdf");
    return JSON.stringify(resume);
  }

  if (name === "save_job") {
    const { data, error } = await supabase
      .from("jobs")
      .insert({
        title: input.title,
        company: input.company,
        location: input.location ?? null,
        url: input.url ?? null,
        skills: input.skills ?? [],
      })
      .select("id")
      .single();

    if (error) {
      throw new Error(`Could not save job: ${error.message}`);
    }

    return `Job saved successfully with ID ${data.id}`;
  }

  if (name === "list_jobs") {
    let query = supabase
      .from("jobs")
      .select("*")
      .order("created_at", { ascending: false });

    if (input.status) {
      query = query.eq("status", input.status);
    }

    const { data, error } = await query;

    if (error) {
      throw new Error(`Could not list jobs: ${error.message}`);
    }

    return JSON.stringify(data);
  }

  if (name === "update_job_status") {
    const { data, error } = await supabase
      .from("jobs")
      .update({ status: input.status })
      .eq("id", input.id!)
      .select("id")
      .maybeSingle();

    if (error) {
      throw new Error(`Could not update job: ${error.message}`);
    }

    if (!data) {
      throw new Error(`Job with ID ${input.id} was not found.`);
    }

    return `Job ${data.id} is now updated to ${input.status}`;
  }

  throw new Error(`Unknown tool: ${name}`);
}
