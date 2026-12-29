
# AI Job Hunter Agent

An AI-powered job search assistant built with **Node.js, TypeScript, Claude AI, and Supabase**.

It helps users find relevant job opportunities, compare job requirements with their resume, manage saved jobs, and generate personalized job application messages.

## Features

- Search for job opportunities using AI-powered web search.
- Read and extract information from resumes (PDF, DOCX, TXT).
- Match job requirements with candidate skills.
- Save and manage jobs in Supabase.
- Update job application status.
- Generate personalized application messages using the candidate's resume.
- Store generated drafts with the related job.

## Tech Stack

- Node.js
- TypeScript
- Anthropic Claude API
- Supabase
- Zod
- Web Search & Fetch

## Getting Started

### 1. Clone the repository

```bash
git clone <your-repository-url>
cd ai-job-hunter
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file:

```env
ANTHROPIC_API_KEY=your_anthropic_api_key
ANTHROPIC_MODEL=your_model_id
SUPABASE_URL=your_supabase_url
SUPABASE_SECRET_KEY=your_supabase_secret_key
```

### 4. Run the project

```bash
npm start
```

## Project Structure

```text
src/
├── index.ts       # Main agent and conversation loop
├── tools.ts       # Custom AI tools
├── db.ts          # Supabase connection
├── resume.ts      # Resume parsing
└── drafts.ts      # Job application draft generation
```

## How It Works

1. The user interacts with the AI agent.
2. Claude uses available tools to search and manage jobs.
3. The agent reads the candidate's resume.
4. Job requirements are compared with candidate skills.
5. Relevant jobs are saved in Supabase.
6. The agent can generate personalized application drafts.

## Future Improvements

- React/Next.js dashboard.
- Job match scores.
- Automated job tracking.
- MCP filesystem integration.
- Improved job recommendations.

---

**Built with Node.js, TypeScript, Claude AI, and Supabase.**
