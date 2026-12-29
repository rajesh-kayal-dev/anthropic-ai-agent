
import Anthropic from "@anthropic-ai/sdk";

import { supabase } from "./db.js";
import { parseResume } from "./resume.js";
import { writeDraft } from "./drafts.js";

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
    // Anthropic server-side tools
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

    // Custom tools
    {
        name: "read_resume",
        description:
            "Read the user's resume and extract skills, experience, education and projects.",
        input_schema: {
            type: "object",
            properties: {},
            required: [],
        },
    },
    {
        name: "save_job",
        description: "Save a relevant job opportunity in Supabase.",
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
                    items: { type: "string" },
                    description: "Required job skills",
                },
            },
            required: ["title", "company"],
        },
    },
    {
        name: "list_jobs",
        description:
            "List saved jobs. You can optionally filter by status.",
        input_schema: {
            type: "object",
            properties: {
                status: {
                    type: "string",
                    description: "Job status filter",
                },
            },
            required: [],
        },
    },
    {
        name: "update_job_status",
        description: "Update the status of a saved job.",
        input_schema: {
            type: "object",
            properties: {
                id: {
                    type: "number",
                    description: "Saved job ID",
                },
                status: {
                    type: "string",
                    description: "New job status",
                },
            },
            required: ["id", "status"],
        },
    },
    {
        name: "draft_message",
        description:
            "Write a short job application message for a saved job using the user's resume and matching skills. Save the message in the job record.",
        input_schema: {
            type: "object",
            properties: {
                job_id: {
                    type: "number",
                    description:
                        "The ID of the saved job for which the application message should be written.",
                },
            },
            required: ["job_id"],
        },
    },
];

// Execute custom tools requested by Claude
export async function runTool(
    name: string,
    input: ToolInput = {}
): Promise<string> {

    // Read resume
    if (name === "read_resume") {
        const resume = await parseResume("./resume.pdf");

        return JSON.stringify(resume);
    }

    // Save job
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
            message: "Job saved successfully.",
            job: data,
        });
    }

    // List jobs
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

    // Update job status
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
            message: "Job status updated successfully.",
            job: data,
        });
    }

    // Draft application message
    if (name === "draft_message") {
        if (input.job_id === undefined) {
            throw new Error("Job ID is required.");
        }

        // 1. Fetch the selected job
        const { data: job, error: jobError } = await supabase
            .from("jobs")
            .select("*")
            .eq("id", input.job_id)
            .single();

        if (jobError || !job) {
            throw new Error(
                `Job with ID ${input.job_id} was not found.`
            );
        }

        // 2. Read candidate profile from resume
        const profile = await parseResume("./resume.pdf");

        if (!profile) {
            throw new Error("Candidate profile not found.");
        }

        // 3. Generate application message
        const draft = await writeDraft(profile, {
            title: job.title,
            company: job.company,
            location: job.location,
            skills: job.skills ?? [],
            matching_skills: job.matching_skills ?? [],
            missing_skills: job.missing_skills ?? [],
        });

        // 4. Save draft in the jobs table
        const { data: updatedJob, error: updateError } =
            await supabase
                .from("jobs")
                .update({ draft })
                .eq("id", input.job_id)
                .select()
                .single();

        if (updateError) {
            throw new Error(
                `Could not save the job draft: ${updateError.message}`
            );
        }

        return JSON.stringify({
            success: true,
            message: "Application message generated and saved.",
            job_id: input.job_id,
            company: job.company,
            draft: updatedJob.draft,
        });
    }

    // Unknown tool
    throw new Error(`Unknown tool: ${name}`);
}
