import { NextResponse } from 'next/server';
import { spawn } from 'child_process';
import { tmpdir } from 'os';
import { writeFileSync, mkdtempSync } from 'fs';
import { join } from 'path';

/**
 * Spawns the date_guard_cli.py script
 */
function runDateGuardPy(text: string, dateStart: string, dateEnd: string, timeoutMs = 60_000): Promise<any> {
  return new Promise((resolve, reject) => {
    // Write text to a temp file
    const base = mkdtempSync(join(tmpdir(), 'evidence-date-'));
    const textPath = join(base, 'doc.txt');
    writeFileSync(textPath, text, { encoding: 'utf8' });

    const args = [
      'python-scripts/date_guard_cli.py', // <-- Use the new date guard script
      '--text_file', textPath,
      '--date_start', dateStart,
      '--date_end', dateEnd,
    ];

    // -----------------------------------------------------------------
    // --- THIS IS THE FIX ---
    // We define the full, absolute path to the Python executable
    // in your virtual environment (venv).
    // Note: Use forward slashes in Node.js paths, even on Windows.
    const venvPythonPath = 'C:/PythonProjects/compliance/venv/Scripts/python.exe';

    // We replace the command 'python' with our new venvPythonPath
    const child = spawn(venvPythonPath, args, {
    // -----------------------------------------------------------------
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let killed = false;

    const timer = setTimeout(() => {
      killed = true;
      child.kill('SIGKILL');
      reject(new Error('date_guard_timeout'));
    }, timeoutMs);

    child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
    child.stderr.on('data', (chunk) => {
      // --- NEW LOGGING ---
      // Let's log stderr as it comes in, this is likely the Python error
      console.error(`[runDateGuardPy] RAW STDERR: ${chunk.toString()}`);
      // -------------------
      stderr += chunk.toString();
    });
    child.on('error', (err) => {
      // --- NEW LOGGING ---
      console.error('[runDateGuardPy] CHILD PROCESS ERROR:', err);
      // -------------------
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (killed) return; // Already rejected

      // This script prints a JSON *object*
      try {
        // --- NEW LOGGING ---
        // Let's log the raw output from Python before we try to parse it
        console.log(`[runDateGuardPy] Raw STDOUT (pre-parse): "${stdout}"`);
        // -------------------

        const parsed = JSON.parse(stdout);
        return resolve(parsed); // Resolve with the parsed object
      } catch (parseError) { // We'll catch the error to log it
        // Fallback on error

        // --- NEW LOGGING ---
        console.error('[runDateGuardPy] JSON PARSE FAILED:', parseError);
        console.error(`[runDateGuardPy] Raw STDOUT that failed parse: "${stdout}"`);
        console.error(`[runDateGuardPy] Script exit code: ${code}`);
        // -------------------

        if (code !== 0 && code !== null) {
          // --- NEW LOGGING ---
          const errorMsg = `date_guard_exit_${code}: ${stderr.slice(0, 500)}`;
          console.error('[runDateGuardPy] SCRIPT FAILED:', errorMsg);
          // -------------------
          return reject(new Error(errorMsg));
        }
        // Include stdout in the error so we can see it in the browser
        return reject(new Error(`date_guard_non_json_output: ${stdout.slice(0, 500)}`));
      }
    });
  });
}

// ... all the import statements ...
// ... the runDateGuardPy function ...

// <-- ADD THIS TEST FUNCTION
export async function GET(req: Request) {
  console.log("GET HANDLER WAS CALLED!");
  return NextResponse.json({ message: "GET request received!" });
}
// ... existing POST function code ...

export async function POST(req: Request) {
  console.log('[run-date-guard] POST handler started.'); // --- NEW LOGGING ---
  try {
    const { text, dateStart, dateEnd } = (await req.json()) as {
      text?: string;
      dateStart?: string;
      dateEnd?: string;
    };

    if (typeof text !== 'string' || typeof dateStart !== 'string' || typeof dateEnd !== 'string') {
      return NextResponse.json({ success: false, error: 'Invalid body' }, { status: 400 });
    }

    let warnings: string[] = [];
    let cleanText = text;
    if (cleanText.length > 200_000) {
      cleanText = cleanText.slice(0, 200_000);
      warnings.push('Text truncated to 200k characters for processing');
    }

    // Call the new Python CLI wrapper
    const result = await runDateGuardPy(cleanText, dateStart, dateEnd);

    console.log('[run-date-guard] Python script success:', result); // --- NEW LOGGING ---
    // This API returns the direct result from the python script
    // The frontend expects this JSON object
    return NextResponse.json(result);
  } catch (e: any) {
    // --- THIS IS THE CHANGE ---
    // We are adding this console.error to make sure the full
    console.error('!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!');
    console.error('[run-date-guard] SCRIPT FAILED, CATCHING ERROR:');
    console.error(e);
    console.error('!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!');
    // --------------------------

    const msg = e?.message || 'Date Guard failed';
    const status = /timeout|exit|non_json/i.test(msg) ? 502 : 500;
    return NextResponse.json({ status: 'FAIL', parsed_date: null, reason: msg }, { status });
  }
}