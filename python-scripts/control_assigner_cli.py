"""
CLI wrapper for control_assigner_pipeline.

Takes --text_file
Runs the pipeline and prints the resulting dictionary as JSON.
"""

import argparse
import json
import sys
from os.path import dirname, abspath

# --- THIS IS THE FIX ---
# We will add the script's *own* directory to the path,
# instead of the parent directory. This assumes
# 'evidence_process_agents.py' is in the same 'python-scripts' folder.
script_dir = dirname(abspath(__file__))
sys.path.append(script_dir)
# --- END FIX ---

pipeline_fn = None # Placeholder

try:
    # --- THIS IS THE 2ND FIX ---
    # We import the *correct* function name 'run_control_assigner'
    # and alias it to the name the script expects.
    from evidence_process_agents import run_control_assigner as control_assigner_pipeline
    # --- END 2ND FIX ---
    pipeline_fn = control_assigner_pipeline
except ImportError as e: # <-- Catch the specific error 'e'
    print(json.dumps({
        "control_id": None,
        "id": None,
        # We print the *actual* error message 'e', not our generic one.
        "rationale": f"python_import_error: {str(e)}. Path: {sys.path}"
    }), file=sys.stderr)
    sys.exit(1)


def main():
    parser = argparse.ArgumentParser(description='Run Control Assigner Pipeline')
    parser.add_argument('--text_file', type=str, required=True, help='Path to the input text file')
    args = parser.parse_args()

    text = "" # Placeholder
    try:
        with open(args.text_file, 'r', encoding='utf-8') as f:
            text = f.read()
    except Exception as e:
        print(json.dumps({
            "control_id": None,
            "id": None,
            "rationale": f"python_file_read_error: {str(e)}"
        }), file=sys.stderr)
        sys.exit(1)

    if pipeline_fn is None:
        print(json.dumps({
            "control_id": None,
            "id": None,
            "rationale": "python_pipeline_function_not_loaded"
        }), file=sys.stderr)
        sys.exit(1)

    try:
        # Run the pipeline
        # 'result' is already a JSON STRING, returned by run_control_assigner
        result = pipeline_fn(text=text)

        # We must flush stderr to make sure our node.js log is in order
        sys.stderr.flush()

        # --- THIS IS THE 3RD AND FINAL FIX ---
        # We just print 'result' directly, since it's already a JSON string.
        # We DO NOT call json.dumps() on it again.
        print(result)
        # --- END 3RD FIX ---

    except Exception as e:
        print(json.dumps({
            "control_id": None,
            "id": None,
            "rationale": f"python_pipeline_error: {str(e)}"
        }), file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()