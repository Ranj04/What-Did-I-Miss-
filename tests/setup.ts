// Clear every integration key so the adapters fall back to demo mode and no
// test can write to live Butterbase or post to Slack/Discord/Telegram.
const INTEGRATION_PREFIXES = ["BUTTERBASE_", "NEXT_PUBLIC_BUTTERBASE_", "ROCKETRIDE_", "XTRACE_", "PHOTON_"];

for (const key of Object.keys(process.env)) {
  if (INTEGRATION_PREFIXES.some((p) => key.startsWith(p))) delete process.env[key];
}

// Route guards read these at request time; tests set them explicitly.
for (const key of ["ADMIN_TOKEN"]) delete process.env[key];
