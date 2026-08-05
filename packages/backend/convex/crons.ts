import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.daily(
	"enforce activity retention",
	{ hourUTC: 3, minuteUTC: 15 },
	internal.retention.enforce,
);

export default crons;
