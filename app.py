from flask import Flask, render_template, request, jsonify
import os
from dotenv import load_dotenv
import requests

app = Flask(__name__)
load_dotenv()

# Configuration
DEFAULT_LLM_PROVIDER = os.getenv("LLM_PROVIDER", "openai").lower()
DEFAULT_OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
DEFAULT_OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4")
DEFAULT_OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
DEFAULT_OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3.2")

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/generate', methods=['POST'])
def generate_frd():
    try:
        data = request.json
        
        # Prepare the prompt
        prompt = f"""
        Create a Functional Requirements Document (FRD) with the following details:
        
        Project Name: {data.get('projectName', '')}
        Project Description: {data.get('projectDescription', '')}
        Stakeholders: {data.get('stakeholders', 'Not specified')}
        Objectives: {data.get('objectives', 'Not specified')}
        Constraints: {data.get('constraints', 'Not specified')}
        Technologies: {data.get('technologies', 'Not specified')}
        """
        
        # Call the appropriate LLM
        if DEFAULT_LLM_PROVIDER == "ollama":
            response = requests.post(
                f"{DEFAULT_OLLAMA_BASE_URL}/api/generate",
                json={
                    "model": DEFAULT_OLLAMA_MODEL,
                    "prompt": prompt,
                    "stream": False
                }
            )
            result = response.json()
            frd_content = result.get("response", "")
        else:  # Default to OpenAI
            headers = {
                "Content-Type": "application/json",
                "Authorization": f"Bearer {DEFAULT_OPENAI_API_KEY}"
            }
            response = requests.post(
                "https://api.openai.com/v1/chat/completions",
                headers=headers,
                json={
                    "model": DEFAULT_OPENAI_MODEL,
                    "messages": [
                        {"role": "system", "content": "You are a technical writer creating detailed Functional Requirements Documents."},
                        {"role": "user", "content": prompt}
                    ]
                }
            )
            result = response.json()
            frd_content = result.get("choices", [{}])[0].get("message", {}).get("content", "")
        
        return jsonify({"success": True, "frd": frd_content})
        
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True, port=5000)