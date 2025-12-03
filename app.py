from flask import Flask, render_template, request, jsonify, send_from_directory
import os
import json
from dotenv import load_dotenv
import requests
import logging
from typing import Dict, List, Optional, Union

app = Flask(__name__)
load_dotenv()

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Configuration
DEFAULT_LLM_PROVIDER = os.getenv("LLM_PROVIDER", "openai").lower()
DEFAULT_OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
DEFAULT_OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4")
DEFAULT_OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
DEFAULT_OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3.2")

# Cache for available models
available_models = {
    "openai": ["gpt-4", "gpt-3.5-turbo"],
    "ollama": ["llama3.2", "mistral", "gemma"]
}

def get_available_ollama_models() -> List[Dict[str, str]]:
    """Fetch available models from Ollama API"""
    try:
        response = requests.get(f"{DEFAULT_OLLAMA_BASE_URL}/api/tags")
        if response.status_code == 200:
            models_data = response.json()
            return [model["name"] for model in models_data.get("models", [])]
    except Exception as e:
        logger.warning(f"Failed to fetch Ollama models: {str(e)}")
    return []

def generate_with_openai(prompt: str, model: str = None) -> str:
    """Generate text using OpenAI API"""
    if not DEFAULT_OPENAI_API_KEY:
        raise ValueError("OpenAI API key is not configured")
        
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {DEFAULT_OPENAI_API_KEY}"
    }
    
    response = requests.post(
        "https://api.openai.com/v1/chat/completions",
        headers=headers,
        json={
            "model": model or DEFAULT_OPENAI_MODEL,
            "messages": [
                {"role": "system", "content": "You are a technical writer creating detailed Functional Requirements Documents."},
                {"role": "user", "content": prompt}
            ],
            "temperature": 0.7
        },
        timeout=60
    )
    
    if response.status_code != 200:
        error_msg = response.json().get("error", {}).get("message", "Unknown error")
        raise Exception(f"OpenAI API error: {error_msg}")
    
    return response.json()["choices"][0]["message"]["content"]

def generate_with_ollama(prompt: str, model: str = None) -> str:
    """Generate text using Ollama API"""
    try:
        response = requests.post(
            f"{DEFAULT_OLLAMA_BASE_URL}/api/generate",
            json={
                "model": model or DEFAULT_OLLAMA_MODEL,
                "prompt": prompt,
                "stream": False,
                "options": {
                    "temperature": 0.7,
                    "top_p": 0.9
                }
            },
            timeout=120
        )
        if response.status_code != 200:
            raise Exception(f"Ollama API error: {response.text}")
        return response.json().get("response", "")
    except requests.exceptions.RequestException as e:
        raise Exception(f"Failed to connect to Ollama: {str(e)}")

def generate_text(prompt: str, provider: str = None, model: str = None) -> str:
    """Generate text using the specified provider and model"""
    provider = (provider or DEFAULT_LLM_PROVIDER).lower()
    
    if provider == "openai":
        return generate_with_openai(prompt, model)
    elif provider == "ollama":
        return generate_with_ollama(prompt, model)
    else:
        raise ValueError(f"Unsupported LLM provider: {provider}")

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/models')
def get_models():
    """Endpoint to get available models"""
    try:
        # Try to fetch Ollama models if available
        ollama_models = get_available_ollama_models()
        if ollama_models:
            available_models["ollama"] = ollama_models
        
        return jsonify({
            "success": True,
            "models": available_models,
            "default_provider": DEFAULT_LLM_PROVIDER,
            "default_openai_model": DEFAULT_OPENAI_MODEL,
            "default_ollama_model": DEFAULT_OLLAMA_MODEL
        })
    except Exception as e:
        logger.error(f"Error getting models: {str(e)}")
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500

@app.route('/api/generate', methods=['POST'])
def generate_frd():
    try:
        data = request.json
        
        # Get provider and model from request or use defaults
        provider = (data.get('provider') or DEFAULT_LLM_PROVIDER).lower()
        model = data.get('model')
        
        # Prepare the prompt
        prompt = f"""
        Create a comprehensive Functional Requirements Document (FRD) with the following details:
        ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        PROJECT INFORMATION
        ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        Project Name: {data.get('projectName', '')}
        Project Description: {data.get('projectDescription', '')}
        Stakeholders: {data.get('stakeholders', 'Not specified')}
        Objectives: {data.get('objectives', 'Not specified')}
        Constraints: {data.get('constraints', 'Not specified')}
        Technologies: {data.get('technologies', 'Not specified')}
        
        ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        FRD STRUCTURE (Follow this EXACTLY)
        ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

        1. INTRODUCTION
        1.1 Purpose - State the document's purpose and intended audience (2-3 sentences)
        1.2 Scope - Define what is included and excluded from the project (1 paragraph)
        1.3 Background - Provide business context and why this project is needed (1-2 paragraphs)
        1.4 References - List relevant documents, standards, or regulations
        1.5 Assumptions and Constraints - List key assumptions and project constraints
        1.6 Document Overview - Brief guide to the document structure

        2. METHODOLOGY
        Describe the requirements gathering approach, validation methods, and stakeholder engagement process (2-3 paragraphs)

        3. FUNCTIONAL REQUIREMENTS
        3.1 Context - Describe the system context and how it fits in the broader ecosystem
        3.2 User Requirements - Detail what users need to accomplish with the system
        3.3 Data Flow - Describe how data moves through the system (use text descriptions)
        3.4 Data Model - Define key entities, attributes, and relationships
        3.5 Functional Requirements Table - Use this EXACT format:

        | Req ID   | Requirement Description                                    |
        |----------|-----------------------------------------------------------|
        | FR-001   | [Clear, testable requirement statement]                    |
        | FR-002   | [Clear, testable requirement statement]                    |
        (Include at least 8-10 functional requirements)

        4. OTHER REQUIREMENTS
        4.1 Interface Requirements - Define UI, API, and integration requirements
        4.2 Data Conversion Requirements - Specify data migration needs
        4.3 Hardware/Software Requirements - List technical prerequisites
        4.4 Operational Requirements - Define support, maintenance, and SLA needs

        5. APPENDIX A — GLOSSARY
        Define key terms and acronyms used in the document

        ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        OUTPUT REQUIREMENTS
        ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
        - Write complete, professional content for EVERY section
        - Use formal business language throughout
        - Ensure all tables are properly formatted with clear column separation
        - Use consistent spacing and alignment in tables
        - Include all section headers exactly as shown
        - Write complete, professional content for EVERY section, leave enough spaces after each subheading
        - Use formal business language throughout
        - NO placeholders (TBD, TBC, [insert], etc.)
        - NO bullet-only sections - use proper paragraphs
        - Include realistic, specific details based on the project type
        - Make requirements SMART: Specific, Measurable, Achievable, Relevant, Time-bound
        - Output ONLY the FRD content - no meta-commentary or explanations

        Begin the FRD now:"""

        
        # Generate the FRD content
        frd_content = generate_text(prompt, provider, model)
        
        return jsonify({
            "success": True, 
            "frd": frd_content,
            "provider": provider,
            "model": model or (DEFAULT_OLLAMA_MODEL if provider == "ollama" else DEFAULT_OPENAI_MODEL)
        })
        
    except Exception as e:
        logger.error(f"Error generating FRD: {str(e)}")
        return jsonify({
            "success": False, 
            "error": str(e)
        }), 500

@app.route('/api/generate-test-cases', methods=['POST'])
def generate_test_cases():
    try:
        data = request.json
        frd_content = data.get('frd', '')
        model = data.get('model')
        provider = (data.get('provider') or DEFAULT_LLM_PROVIDER).lower()
        
        if not frd_content:
            return jsonify({"success": False, "error": "FRD content is required"}), 400
            
        prompt = f"""
        Act as a senior QA/Test Engineer.
        Read the FRD I provide and generate complete, high-quality test cases for every functional requirement.

        Follow these rules:

        Test Case Structure

        For each requirement (FR-XXX), generate 2–3 fully detailed test cases using this format:

        Test Case ID: TC-XXX
        Requirement ID: FR-XXX
        Title: [Short descriptive title]

        Preconditions:
        - [...]

        Test Steps:
        1. Step one
        2. Step two
        3. ...

        Expected Result:
        - [...]

        Priority: High/Medium/Low

        Rules

        Test Case IDs must be sequential (TC-001, TC-002…)

        Requirement IDs must match the FRD exactly

        Steps must be clear, actionable, and testable

        Expected results must be measurable and unambiguous

        Cover:

        Positive paths

        Negative paths

        Edge cases

        Validation and error handling

        Performance or AI-related behavior (if applicable)

        No placeholders or vague descriptions

        Output only the test cases, nothing else

        Include a Summary Table

        At the top, add:

        | Test Case ID | Requirement ID | Title | Priority |
        |--------------|----------------|-------|----------|


        Provide test cases for the following FRD:

        Here is the FRD content:
        {frd_content}
        """
        
        test_cases = generate_text(prompt, provider, model)
        return jsonify({
            "success": True,
            "testCases": test_cases,
            "provider": provider,
            "model": model or (DEFAULT_OLLAMA_MODEL if provider == "ollama" else DEFAULT_OPENAI_MODEL)
        })
        
    except Exception as e:
        logger.error(f"Error generating test cases: {str(e)}")
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/api/analyze-code', methods=['POST'])
def analyze_code():
    try:
        data = request.json
        code = data.get('code', '')
        model = data.get('model')
        provider = (data.get('provider') or DEFAULT_LLM_PROVIDER).lower()
        
        if not code:
            return jsonify({"success": False, "error": "Code content is required"}), 400
            
        # In app.py, update the analyze_code function prompt:
        prompt = f"""
        Act as a highly experienced senior software engineer and code quality reviewer, similar to ChatGPT’s internal code analysis mode.
    Your job is to deeply analyze the code I provide and give a comprehensive, thoughtful, real-world review — just like a top-tier engineer would during a professional code audit.

    When reviewing the code, do the following naturally and conversationally:

    🔍 1. Understand the Intent

    First infer what the code is trying to do

    Identify whether the approach aligns with clean engineering principles

    Highlight any conceptual misunderstandings or misapplied patterns

    🧠 2. Deep Code Review (ChatGPT-style reasoning)

    Evaluate the code across dimensions:

    Readability & Style

    Clarity of logic

    Naming quality

    Comment usage

    Structural clarity of functions/classes

    Maintainability

    Modularity

    Reusability

    Coupling & cohesion

    Testability

    Robustness & Reliability

    Edge case handling

    Error handling quality

    Null/undefined safety

    Potential runtime issues

    Performance

    Unnecessary computations

    Inefficient loops/queries

    Memory considerations

    Security (if applicable)

    Injection vulnerabilities

    Data validation gaps

    Unsafe external calls

    🪲 3. Identify Issues

    Point out:

    Bugs or logical flaws

    Anti-patterns

    Smells (e.g., long methods, global state)

    Framework misuse

    Pitfalls or risks in production environments

    Explain why each issue matters.

    🚀 4. Actionable Suggestions

    Provide clear, senior-level guidance:

    How to refactor

    How to restructure

    Better API usage

    Which patterns or principles to apply (SOLID, DRY, etc.)

    What to rewrite for clarity or safety

    ✨ 5. Provide Improved Code Snippets

    Rewrite problematic parts using:

    Cleaner structure

    Best practices

    Modern conventions

    Improved logic and efficiency

    Provide just enough rewritten code to illustrate improvements — not a full rewrite unless needed.

    📊 6. Final Summary

    Give a ChatGPT-style evaluation summarizing:

    Strengths

    Weaknesses

    Biggest risks

    Key opportunities for improvement

📥 Now analyze this code:
        {code}
        ```
        """
        
        analysis = generate_text(prompt, provider, model)
        return jsonify({
            "success": True,
            "analysis": analysis,
            "provider": provider,
            "model": model or (DEFAULT_OLLAMA_MODEL if provider == "ollama" else DEFAULT_OPENAI_MODEL)
        })
        
    except Exception as e:
        logger.error(f"Error analyzing code: {str(e)}")
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/static/<path:path>')
def serve_static(path):
    return send_from_directory('static', path)

if __name__ == '__main__':
    # Ensure uploads directory exists
    os.makedirs('uploads', exist_ok=True)
    
    # Log startup info
    logger.info(f"Starting FRD Generator with {DEFAULT_LLM_PROVIDER} as default provider")
    if DEFAULT_LLM_PROVIDER == "openai" and not DEFAULT_OPENAI_API_KEY:
        logger.warning("OpenAI API key not found. Please set OPENAI_API_KEY environment variable.")
    
    app.run(debug=True, port=5000, host='0.0.0.0')