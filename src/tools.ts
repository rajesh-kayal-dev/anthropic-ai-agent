import Anthropic from "@anthropic-ai/sdk";
import { supabase } from "./db.js";
import { parseResume } from "./resume.js";
import { scoreJob } from "./match.js";

export type ToolInput = {
    title?: string;
    company?: string;
    location?: string;
    url?: string;
    skills?: string[];
    status?: string;
    id?: number;
    job_id?: number;
    requirements?: string;
};

// All available tools
export const tools: Anthropic.ToolUnion[] = [
    {
        name: "score_job",
        description:
            "Compare a saved job with the user's resume. Call this after saving each job. Pass the saved job ID and its full job description, required skills, and experience requirements.",
        input_schema: {
            type: "object",
            properties: {
                job_id: {
                    type: "number",
                    description: "The ID returned by save_job.",
                },
                requirements: {
                    type: "string",
                    description:
                        "The job description, required skills, and experience requirements.",
                },
            },
            required: ["job_id", "requirements"],
        },
    },
    // Anthropic web search tool
    {
        type: "web_search_20250305",
        name: "web_search",
        max_uses: 5,
        user_location: {
            type: "approximate",
            city: "Noida",
            region: "Uttar Pradesh",
            country: "IN",
            timezone: "Asia/Kolkata",
        },
    },

    // Anthropic web fetch tool
    {
        type: "web_fetch_20250910",
        name: "web_fetch",
        max_uses: 10,
        citations: {
            enabled: true,
        },
    },

    // Read resume
    {
        name: "read_resume",
        description: "Read the user's resume and return their profile details.",
        input_schema: {
            type: "object",
            properties: {},
            required: [],
        },
    },

    // Save job
    {
        name: "save_job",
        description: "Save a relevant job listing to Supabase.",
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
                    description: "Required skills",
                },
            },
            required: ["title", "company"],
        },
    },

    // List jobs
    {
        name: "list_jobs",
        description: "List saved jobs. Can filter by application status.",
        input_schema: {
            type: "object",
            properties: {
                status: {
                    type: "string",
                    enum: ["saved", "applied", "interview", "rejected"],
                },
            },
            required: [],
        },
    },

    // Update job status
    {
        name: "update_job_status",
        description: "Update the application status of a saved job.",
        input_schema: {
            type: "object",
            properties: {
                id: {
                    type: "integer",
                    description: "Job ID",
                },
                status: {
                    type: "string",
                    enum: ["saved", "applied", "interview", "rejected"],
                },
            },
            required: ["id", "status"],
        },
    },
];

// Execute custom tools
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
            message: "Job saved successfully",
            job: data,
        });
    }

    // List jobs
    if (name === "list_jobs") {
        const { data, error } = await supabase
            .from("jobs")
            .select("*")
            .order("match_score", {
                ascending: false,
                nullsFirst: false,
            });

        if (error) {
            throw new Error(`Failed to fetch jobs: ${error.message}`);
        }

        return JSON.stringify(data);
    }

    // Update job status
    if (name === "update_job_status") {
        if (!input.id || !input.status) {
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

    // Score job
    if (name === "score_job") {
        if (!input.job_id || !input.requirements?.trim()) {
            throw new Error(
                "Job ID and job requirements are required."
            );
        }

        // Get saved job
        const { data: job, error: fetchError } = await supabase
            .from("jobs")
            .select("id, title, company")
            .eq("id", input.job_id)
            .single();

        if (fetchError || !job) {
            throw new Error(
                `Job with ID ${input.job_id} was not found.`
            );
        }

        // Read candidate resume
        const profile = await parseResume("./resume.pdf");

        if (!profile) {
            throw new Error("Resume profile not found.");
        }

        // Compare resume with job requirements
        const match = await scoreJob(
            profile,
            `
            Job Title: ${job.title}
            Company: ${job.company}

            Job Requirements:
            ${input.requirements}
            `
        );

        // Update matching details in database
        const { data: updatedJob, error: updateError } =
            await supabase
                .from("jobs")
                .update({
                    match_score: match.score,
                    matching_skills: match.matching_skills,
                    missing_skills: match.missing_skills,
                    match_reason: match.reason,
                    updated_at: new Date().toISOString(),
                })
                .eq("id", input.job_id)
                .select()
                .single();

        if (updateError) {
            throw new Error(
                `Failed to save job score: ${updateError.message}`
            );
        }

        return JSON.stringify({
            success: true,
            message: "Job scored successfully",
            match,
            job: updatedJob,
        });
    }

    throw new Error(`Unknown tool: ${name}`);
}