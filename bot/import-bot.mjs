// This pre-launch importer stored Discord identities and attachments.
// Kept as an inert entrypoint so old launch commands fail without connecting.
console.error('Checkpoint imports are retired. Use the Discord login on Onchain Wrapped.');
process.exitCode = 1;
