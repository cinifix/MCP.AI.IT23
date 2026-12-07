import { cronJobs } from "convex/server";

const crons = cronJobs();

// Archived records are retained indefinitely. Do not schedule automatic
// archival or deletion jobs; records are removed only by an explicit user action.

export default crons;
