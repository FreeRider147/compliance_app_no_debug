import { NextResponse } from 'next/server';
import { spawn } from 'child_process';
import { tmpdir } from 'os';
import { writeFileSync, mkdtempSync } from 'fs';
import { join } from 'path';

/**
 * Spawns the control_assigner_cli.py script
 */
function runControlAssignerPy(text: string, timeoutMs = 60_000): Promise<string> {
  return new Promise((resolve, reject) => {
    // Write text to a temp file
    const base = mkdtempSync(join(tmpdir(), 'evidence-assign-'));
    const textPath = join(base, 'doc.txt');
    writeFileSync(textPath, text, { encoding: 'utf8' });

    const args = [
      'python-scripts/control_assigner_cli.py', // <-- Use the new assigner script
      '--text_file',
      textPath,
    ];
    const venvPythonPath = 'C:/PythonProjects/compliance/venv/Scripts/python.exe';
    const child = spawn(venvPythonPath, args, {
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let killed = false;

    const timer = setTimeout(() => {
      killed = true;
      child.kill('SIGKILL');
      reject(new Error('control_assigner_timeout'));
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      // --- NEW LOGGING ---
      console.error(`[runControlAssignerPy] RAW STDERR: ${chunk.toString()}`);
      // -------------------
      stderr += chunk.toString();
    });
    child.on('error', (err) => {
      // --- NEW LOGGING ---
      console.error('[runControlAssignerPy] CHILD PROCESS ERROR:', err);
      // -------------------
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (killed) return; // Already rejected

      // --- NEW LOGGING ---
      // Log the raw output from Python before we do anything else
      console.log(`[runControlAssignerPy] Raw STDOUT (pre-validation): "${stdout}"`);
      console.log(`[runControlAssignerPy] Script exit code: ${code}`);
      // -------------------

      // This script prints a JSON *string*.
      // The frontend expects to parse this string itself.
      if (code === 0) {
        // Try to validate it's JSON-like, but resolve the string
        if (stdout.trim().startsWith('{') && stdout.trim().endsWith('}')) {
          return resolve(stdout); // Resolve with the raw string
        } else {
          // --- NEW LOGGING ---
          console.error('[runControlAssignerPy] STDOUT VALIDATION FAILED: Not JSON-like.');
          // -------------------
          return reject(new Error(`assigner_non_json_string: ${stdout.slice(0, 500)}`));
        }
      } else {
        // --- NEW LOGGING ---
        const errorMsg = `control_assigner_exit_${code}: ${stderr.slice(0, 500)}`;
        console.error('[runControlAssignerPy] SCRIPT FAILED:', errorMsg);
        // -------------------
        return reject(new Error(errorMsg));
      }
    });
  });
}

export async function POST(req: Request) {
  console.log('[run-control-assigner] POST handler started.'); // --- NEW LOGGING ---
  try {
    const { text } = (await req.json()) as { text?: string };

    if (typeof text !== 'string') {
      return NextResponse.json({ success: false, error: 'Invalid body' }, { status: 400 });
    }

    let warnings: string[] = [];
    let cleanText = text;
    if (cleanText.length > 200_000) {
      cleanText = cleanText.slice(0, 200_000);
      warnings.push('Text truncated to 200k characters for processing');
    }

    // Call the new Python CLI wrapper
    const resultJsonString = await runControlAssignerPy(cleanText);

    console.log('[run-control-assigner] Python script success.'); // --- NEW LOGGING ---
    // Return the raw string, as the frontend expects
    return new Response(resultJsonString, {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e: any) {
    // --- NEW LOGGING ---
    console.error('!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!');
    console.error('[run-control-assigner] SCRIPT FAILED, CATCHING ERROR:');
    console.error(e);
    console.error('!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!');
    // -------------------

    const msg = e?.message || 'Control Assigner failed';
    const status = /timeout|exit|non_json/i.test(msg) ? 502 : 500;
    // Return a JSON error *object*
    return NextResponse.json({ control_id: null, id: null, rationale: msg }, { status });
  }
}