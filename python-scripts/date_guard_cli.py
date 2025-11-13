"""
CLI wrapper for date_guard_pipeline.

Takes --text_file, --date_start, --date_end
Runs the pipeline and prints the resulting dictionary as JSON.
"""

import argparse
import json
import sys
from os.path import dirname, abspath

# Add the parent directory (which contains 'evidence_process_agents') to the path
# This allows importing from evidence_process_agents
script_dir = dirname(abspath(__file__))
parent_dir = dirname(script_dir)
sys.path.append(parent_dir)

pipeline_fn = None # Placeholder

try:
    # Now we can import from the sibling module
    from evidence_process_agents import date_guard_pipeline
    pipeline_fn = date_guard_pipeline
except ImportError:
    print(json.dumps({
        "status": "FAIL", 
        "parsed_date": None, 
        "reason": f"python_import_error: Could not find evidence_process_agents. Path: {sys.path}"
    }), file=sys.stderr)
    sys.exit(1)


def main():
    parser = argparse.ArgumentParser(description='Run Date Guard Pipeline')
    parser.add_argument('--text_file', type=str, required=True, help='Path to the input text file')
    parser.add_argument('--date_start', type=str, required=True, help='Start date (YYYY-MM-DD)')
    parser.add_argument('--date_end', type=str, required=True, help='End date (YYYY-MM-DD)')
    args = parser.parse_args()

    text = "" # Placeholder
    try:
        with open(args.text_file, 'r', encoding='utf-8') as f:
            text = f.read()
    except Exception as e:
        print(json.dumps({
            "status": "FAIL", 
            "parsed_date": None, 
            "reason": f"python_file_read_error: {str(e)}"
        }), file=sys.stderr)
        sys.exit(1)

    if pipeline_fn is None:
        print(json.dumps({
            "status": "FAIL", 
            "parsed_date": None, 
            "reason": "python_pipeline_function_not_loaded"
        }), file=sys.stderr)
        sys.exit(1)

    try:
        # --- DEBUGGING REMOVED ---
        # The debug print statement that was here has been removed,
        # as it was causing the JSON parse error.
        # --- END DEBUGGING REMOVED ---
        
        # Run the pipeline
        result = pipeline_fn(text=text, date_start=args.date_start, date_end=args.date_end)
        
        # Print the resulting dictionary as a JSON string to stdout
        # This will now be the *only* thing printed to stdout.
        print(json.dumps(result))
        
    except Exception as e:
        print(json.dumps({
            "status": "FAIL", 
            "parsed_date": None, 
            "reason": f"python_pipeline_error: {str(e)}"
        }), file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()