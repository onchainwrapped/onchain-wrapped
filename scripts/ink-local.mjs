// Kept separate for offline testing of the non-interactive checks.
import {main,explain} from './ink-console.mjs';
main(process.argv.slice(2),process.cwd()).catch(error=>{
 console.error('Interrompido.',explain(error));
 process.exitCode=1;
});
