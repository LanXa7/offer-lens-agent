import { askConfiguredAdvisor } from "./service";

const [accountId, ...questionParts] = process.argv.slice(2);
const question = questionParts.join(" ").trim();

if (!accountId || !question) {
  process.stderr.write("Usage: bun run agent:ask -- <account-id> <question>\n");
  process.exitCode = 2;
} else {
  try {
    const result = await askConfiguredAdvisor(accountId, question);
    for (const trace of result.traces) process.stdout.write(JSON.stringify(trace) + "\n");
    process.stdout.write(JSON.stringify({ status: result.status, answer: result.answer }) + "\n");
  } catch {
    process.stderr.write(
      "Agent request failed. Check the account model configuration and server services.\n",
    );
    process.exitCode = 1;
  }
}
