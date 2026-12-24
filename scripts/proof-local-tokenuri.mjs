// Compatibility entry point. Uses an isolated loopback Anvil for each proof.
// The old GLB and relief encoders have been retired.
if(process.argv.includes('--ipfs'))throw Error('Run node scripts/rehearse.mjs --ipfs after verifying the full sample.');
await import('./rehearse.mjs');
await import('./export-token-preview.mjs');
