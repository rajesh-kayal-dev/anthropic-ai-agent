
import Anthropic from "@anthropic-ai/sdk";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { supabase } from "./db.js";
import { parseResume } from "./resume.js";

// Input type for custom tools
export interface ToolInput {
    id?: number | string;
    job_id?: number;
    title?: string;
    company?: string;
    location?: string;
    url?: string;
    skills?: string[];
    status?: string;
    content?: string;
}

// All tools available to Claude
export const tools: Anthropic.ToolUnion[] = [
    // --------------------------------
    // Anthropic server-side tools
    // --------------------------------
    {
        type: "web_search_20250305",
        name: "web_search",
        max_uses: 5,
    },
    {
        type: "web_fetch_20250910",
        name: "web_fetch",
        max_uses: 10,
        citations: {
            enabled: true,
        },
    },

    // --------------------------------
    // Custom tools
    // --------------------------------
    {
        name: "read_resume",
        description:
            "Read and extract information from the user's resume. Use this to understand their skills, experience, education and projects.",
        input_schema: {
            type: "object",
            properties: {},
            required: [],
        },
    },
    {
        name: "save_job",
        description:
            "Save a relevant job opportunity to the Supabase jobs database.",
        input_schema: {
            type: "object",
            properties: {
                title: {
                    type: "string",
                    description: "Job title",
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
                    description: "Job application URL",
                },
                skills: {
                    type: "array",
                    items: {
                        type: "string",
                    },
                    description: "Required skills for the job",
                },
            },
            required: ["title", "company"],
        },
    },
    {
        name: "list_jobs",
        description:
            "Get saved jobs from the database. Optionally filter jobs by their status.",
        input_schema: {
            type: "object",
            properties: {
                status: {
                    type: "string",
                    description: "Filter jobs by status",
                },
            },
            required: [],
        },
    },
    {
        name: "update_job_status",
        description:
            "Update the status of an existing saved job. Requires the job ID and new status.",
        input_schema: {
            type: "object",
            properties: {
                id: {
                    type: "number",
                    description: "ID of the saved job",
                },
                status: {
                    type: "string",
                    description:
                        "New status, for example saved, applied, rejected or interview",
                },
            },
            required: ["id", "status"],
        },
    },
    {
        name: "draft_application",
        description:
            "Create a job application draft using the user's actual resume details and the job requirements. Save the draft in Supabase and as a local Markdown file. Never submit the application.",
        input_schema: {
            type: "object",
            properties: {
                job_id: {
                    type: "number",
                    description: "ID of the saved job, if available",
                },
                title: {
                    type: "string",
                    description: "Job title",
                },
                company: {
                    type: "string",
                    description: "Company name",
                },
                content: {
                    type: "string",
                    description: "Complete application draft",
                },
            },
            required: ["title", "company", "content"],
        },
    },
];

// Execute custom tools requested by Claude
export async function runTool(
    name: string,
    input: ToolInput = {}
): Promise<string> {

    // --------------------------------
    // Read resume
    // --------------------------------
    if (name === "read_resume") {
        const resume = await parseResume("./resume.pdf");

        return JSON.stringify(resume);
    }

    // --------------------------------
    // Save job
    // --------------------------------
    if (name === "save_job") {
        if (!input.title || !input.company) {
            throw new Error("Job title and company are required.");
        }

        const { data, error } = await supabase
            .from("jobs")
            .insert({
                title: input.title,
                company: input.company,
                location: input.location ?? null,
                url: input.url ?? null,
                skills: input.skills ?? [],
            })
            .select()
            .single();

        if (error) {
            throw new Error(`Failed to save job: ${error.message}`);
        }

        return JSON.stringify({
            success: true,
            message: "Job saved successfully",
            job: data,
        });
    }

    // --------------------------------
    // List jobs
    // --------------------------------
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
            throw new Error(`Failed to fetch jobs: ${error.message}`);
        }

        return JSON.stringify(data);
    }

    // --------------------------------
    // Update job status
    // --------------------------------
    if (name === "update_job_status") {
        if (input.id === undefined || !input.status) {
            throw new Error("Job ID and status are required.");
        }

        const { data, error } = await supabase
            .from("jobs")
            .update({
                status: input.status,
                updated_at: new Date().toISOString(),
            })
            .eq("id", input.id)
            .select()
            .maybeSingle();

        if (error) {
            throw new Error(`Failed to update job: ${error.message}`);
        }

        if (!data) {
            throw new Error(`Job with ID ${input.id} was not found.`);
        }

        return JSON.stringify({
            success: true,
            message: "Job status updated successfully",
            job: data,
        });
    }

    // --------------------------------
    // Draft job application
    // --------------------------------
    if (name === "draft_application") {
        if (!input.title || !input.company || !input.content) {
            throw new Error(
                "Job title, company and application content are required."
            );
        }

        // Create a safe filename
        const slug = `${input.company}-${input.title}`
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");

        const fileName = `${slug}-${Date.now()}.md`;

        const folderPath = path.resolve("applications");
        const filePath = path.join(folderPath, fileName);

        // Create local applications folder
        await mkdir(folderPath, { recursive: true });

        // Save draft in Supabase
        const { data, error } = await supabase
            .from("applications")
            .insert({
                job_id: input.job_id ?? null,
                title: input.title,
                company: input.company,
                content: input.content,
            })
            .select()
            .single();

        if (error) {
            throw new Error(
                `Failed to save application: ${error.message}`
            );
        }

        // Save draft locally as Markdown
        const markdown = `# ${input.title} - ${input.company}

${input.content}
`;

        await writeFile(filePath, markdown, "utf8");

        return JSON.stringify({
            success: true,
            message: "Application draft created successfully.",
            application: data,
            filePath,
        });
    }

    // --------------------------------
    // Unknown tool
    // --------------------------------
    throw new Error(`Unknown tool: ${name}`);
}
