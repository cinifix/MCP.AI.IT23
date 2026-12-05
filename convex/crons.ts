import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Singapore time 02:00 daily (18:00 UTC on the previous day).
crons.daily(
  "archive activity logs older than 30 days",
  { hourUTC: 18 },
  internal.logs.archiveExpiredActivityLogs
);

export default crons;
