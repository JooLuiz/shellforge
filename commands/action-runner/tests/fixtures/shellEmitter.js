"use strict";

/**
 * Test helper run as a child process by the shell tests: writes known output so the tests
 * don't depend on PowerShell. Usage: node shellEmitter.js <mode> [...args]
 *   out <text> / err <text>          write text to stdout / stderr
 *   exit <code> <stdout> <stderr>     write both, then exit with <code>
 *   sleep <ms>                        print "started", then wait <ms>
 *   big <count> <stdout|stderr>       write <count> "x" characters
 *   splitBytes <hexA> <hexB>          write two raw byte chunks 50ms apart
 *   lines <count> <delayMs>           print "line N" every <delayMs>
 *   progress <count> <delayMs>        print a carriage return + "N0%" every <delayMs> (no "\n")
 */

const [mode, ...args] = process.argv.slice(2);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const CARRIAGE_RETURN = String.fromCharCode(13);

async function main() {
  switch (mode) {
    case "out":
      process.stdout.write(args[0]);
      return;
    case "err":
      process.stderr.write(args[0]);
      return;
    case "exit":
      process.stdout.write(args[1] ?? "");
      process.stderr.write(args[2] ?? "");
      process.exitCode = Number(args[0]);
      return;
    case "sleep":
      process.stdout.write("started\n");
      await wait(Number(args[0]));
      return;
    case "big": {
      const stream = args[1] === "stderr" ? process.stderr : process.stdout;
      stream.write("x".repeat(Number(args[0])));
      return;
    }
    case "splitBytes":
      process.stdout.write(Buffer.from(args[0], "hex"));
      await wait(50);
      process.stdout.write(Buffer.from(args[1], "hex"));
      return;
    case "lines":
      for (let lineNumber = 1; lineNumber <= Number(args[0]); lineNumber++) {
        process.stdout.write(`line ${lineNumber}\n`);
        await wait(Number(args[1]));
      }
      return;
    case "progress":
      for (let step = 1; step <= Number(args[0]); step++) {
        process.stdout.write(`${CARRIAGE_RETURN}${step}0%`);
        await wait(Number(args[1]));
      }
      return;
    default:
      throw new Error(`unknown mode ${mode}`);
  }
}

main();
