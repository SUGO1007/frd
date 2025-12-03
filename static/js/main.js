// DOM Elements
const frdForm = document.getElementById('frdForm');
const llmProviderSelect = document.getElementById('llmProvider');
const modelSelect = document.getElementById('modelSelect');
const generateBtn = document.getElementById('generateBtn');
const loadingElement = document.getElementById('loading');
const resultElement = document.getElementById('result');
const frdContentElement = document.getElementById('frdContent');
const copyBtn = document.getElementById('copyBtn');
const downloadPdfBtn = document.getElementById('downloadPdfBtn');
const downloadTxtBtn = document.getElementById('downloadTxtBtn');

// Tab functionality
const tabButtons = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');

tabButtons.forEach(button => {
    button.addEventListener('click', () => {
        // Remove active class from all buttons and contents
        tabButtons.forEach(btn => btn.classList.remove('active'));
        tabContents.forEach(content => content.classList.remove('active'));
        
        // Add active class to clicked button and corresponding content
        button.classList.add('active');
        const tabId = button.getAttribute('data-tab');
        document.getElementById(tabId).classList.add('active');
    });
});

// State
let availableModels = {
    openai: [],
    ollama: []
};

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    loadModels();
    setupEventListeners();
});

// Load available models from the backend
async function loadModels() {
    try {
        const response = await fetch('/api/models');
        const data = await response.json();
        
        if (data.success) {
            availableModels = data.models;
            
            // Set default provider
            const defaultProvider = data.default_provider || 'openai';
            llmProviderSelect.value = defaultProvider;
            
            // Update all model selects
            updateAllModelSelects(defaultProvider, data);
            
            // Set up provider change handler
            llmProviderSelect.addEventListener('change', (e) => {
                updateAllModelSelects(e.target.value, data);
            });
            
        } else {
            showError('Failed to load models: ' + (data.error || 'Unknown error'));
        }
    } catch (error) {
        console.error('Error loading models:', error);
        showError('Failed to load models. Please check your connection and try again.');
    }
}

// Update all model selects with available models
function updateAllModelSelects(provider, data) {
    const modelSelects = [
        { id: 'modelSelect', defaultModel: data.default_openai_model || 'gpt-4' },
        { id: 'testCaseModel', defaultModel: data.default_openai_model || 'gpt-4' },
        { id: 'codeModel', defaultModel: data.default_openai_model || 'gpt-4' }
    ];

    modelSelects.forEach(select => {
        const element = document.getElementById(select.id);
        if (element) {
            updateModelSelect(element, provider, availableModels[provider] || [], select.defaultModel);
        }
    });
}

// Update a single model select element
function updateModelSelect(selectElement, provider, models, defaultModel) {
    // Clear existing options
    selectElement.innerHTML = '';

    if (models.length === 0) {
        selectElement.innerHTML = '<option value="">No models available</option>';
        return;
    }

    // Add model options
    models.forEach(model => {
        const option = document.createElement('option');
        option.value = model;
        option.textContent = model;
        selectElement.appendChild(option);
    });

    // Set default model
    if (models.includes(defaultModel)) {
        selectElement.value = defaultModel;
    } else if (models.length > 0) {
        selectElement.selectedIndex = 0;
    }
}

// Setup event listeners
function setupEventListeners() {
    // Form submission
    frdForm.addEventListener('submit', handleFormSubmit);
    
    // Copy to clipboard
    copyBtn.addEventListener('click', copyToClipboard);
    
    // Download as text
    downloadTxtBtn.addEventListener('click', downloadAsText);
    
    // Download as PDF (placeholder)
    downloadPdfBtn.addEventListener('click', downloadAsPdf);
    
    // File input change
    const codeFileInput = document.getElementById('codeFile');
    if (codeFileInput) {
        codeFileInput.addEventListener('change', handleFileUpload);
    }
    
    // Generate test cases button
    const generateTestCasesBtn = document.getElementById('generateTestCasesBtn');
    if (generateTestCasesBtn) {
        generateTestCasesBtn.addEventListener('click', handleGenerateTestCases);
    }
    
    // Analyze code button
    const analyzeCodeBtn = document.getElementById('analyzeCodeBtn');
    if (analyzeCodeBtn) {
        analyzeCodeBtn.addEventListener('click', handleAnalyzeCode);
    }

    // Tab change handler for auto-populating FRD content
    document.querySelectorAll('.tab-btn').forEach(button => {
        button.addEventListener('click', () => {
            if (button.getAttribute('data-tab') === 'testcase-tab') {
                setupTestGeneratorWithFRD();
            }
        });
    });
}

// Handle form submission
async function handleFormSubmit(e) {
    e.preventDefault();
    
    // Get form data
    const formData = {
        provider: llmProviderSelect.value,
        model: modelSelect.value,
        projectName: document.getElementById('projectName').value,
        projectDescription: document.getElementById('projectDescription').value,
        stakeholders: document.getElementById('stakeholders').value,
        objectives: document.getElementById('objectives').value,
        constraints: document.getElementById('constraints').value,
        technologies: document.getElementById('technologies').value
    };
    
    // Validate form
    if (!formData.projectName || !formData.projectDescription) {
        showError('Project name and description are required');
        return;
    }
    
    // Show loading state
    setLoading(true);
    
    try {
        // Call the API
        const response = await fetch('/api/generate', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(formData)
        });
        
        const data = await response.json();
        
        if (data.success) {
            // Display the generated FRD
            displayResult(data.frd);
        } else {
            showError(data.error || 'Failed to generate FRD');
        }
    } catch (error) {
        console.error('Error generating FRD:', error);
        showError('An error occurred while generating the FRD. Please try again.');
    } finally {
        setLoading(false);
    }
}

// Handle test case generation
async function handleGenerateTestCases() {
    const frdInput = document.getElementById('frdInput').value;
    const modelSelect = document.getElementById('testCaseModel');
    const provider = llmProviderSelect.value;
    const model = modelSelect.value;
    
    if (!frdInput) {
        showError('Please provide FRD content or requirements');
        return;
    }
    
    if (!model) {
        showError('Please select a model');
        return;
    }
    
    const loadingElement = document.getElementById('testCasesLoading');
    const resultElement = document.getElementById('testCasesResult');
    const contentElement = document.getElementById('testCasesContent');
    
    // Show loading
    loadingElement.style.display = 'flex';
    resultElement.style.display = 'none';
    
    try {
        // Call the test case generation API
        const response = await fetch('/api/generate-test-cases', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                frd: frdInput,
                model: model,
                provider: provider
            })
        });
        
        const data = await response.json();
        
        if (data.success) {
            // Display the generated test cases
            contentElement.textContent = data.testCases;
            resultElement.style.display = 'block';
            
            // Add download handler
            const downloadBtn = document.getElementById('downloadTestCasesBtn');
            if (downloadBtn) {
                downloadBtn.onclick = () => {
                    downloadAsText(data.testCases, 'test-cases.txt');
                };
            }
        } else {
            showError(data.error || 'Failed to generate test cases');
        }
    } catch (error) {
        console.error('Error generating test cases:', error);
        showError('An error occurred while generating test cases. Please try again.');
    } finally {
        loadingElement.style.display = 'none';
    }
}

// Handle code analysis
async function handleAnalyzeCode() {
    const codeInput = document.getElementById('codeInput');
    const codeFile = document.getElementById('codeFile');
    const modelSelect = document.getElementById('codeModel');
    const provider = llmProviderSelect.value;
    let model = modelSelect.value;
    
    let code = codeInput.value;
    
    // If file is uploaded, use its content
    if (codeFile.files.length > 0) {
        const file = codeFile.files[0];
        code = await readFileAsText(file);
    }
    
    if (!code) {
        showError('Please provide code or upload a file');
        return;
    }
    
    if (!model) {
        showError('Please select a model');
        return;
    }
    
    const loadingElement = document.getElementById('codeAnalysisLoading');
    const resultElement = document.getElementById('codeAnalysisResult');
    const contentElement = document.getElementById('codeAnalysisContent');
    
    // Show loading
    loadingElement.style.display = 'flex';
    resultElement.style.display = 'none';
    
    try {
        // Call the code analysis API
        const response = await fetch('/api/analyze-code', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                code: code,
                model: model,
                provider: provider
            })
        });
        
        const data = await response.json();
        
        if (data.success) {
            // Display the code analysis
            contentElement.innerHTML = formatCodeAnalysis(data.analysis);
            resultElement.style.display = 'block';
        } else {
            showError(data.error || 'Failed to analyze code');
        }
    } catch (error) {
        console.error('Error analyzing code:', error);
        showError('An error occurred while analyzing the code. Please try again.');
    } finally {
        loadingElement.style.display = 'none';
    }
}

// Helper function to read file as text
function readFileAsText(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = (e) => reject(e);
        reader.readAsText(file);
    });
}

// Helper function to format code analysis
function formatCodeAnalysis(analysis) {
    // Simple markdown to HTML conversion
    return analysis
        .replace(/\n### (.*?)\n/g, '<h3>$1</h3>')
        .replace(/\n## (.*?)\n/g, '<h2>$1</h2>')
        .replace(/\n# (.*?)\n/g, '<h1>$1</h1>')
        .replace(/\n- (.*?)\n/g, '<li>$1</li>')
        .replace(/\n\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\n\*(.*?)\*/g, '<em>$1</em>')
        .replace(/\n/g, '<br>');
}

// Handle file upload
function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const fileType = file.name.split('.').pop().toLowerCase();
    const codeInput = document.getElementById('codeInput');
    
    if (['py', 'js', 'java', 'c', 'cpp', 'cs', 'go', 'rb', 'php', 'ts'].includes(fileType)) {
        const reader = new FileReader();
        reader.onload = (e) => {
            codeInput.value = e.target.result;
        };
        reader.readAsText(file);
    } else {
        showError('Please upload a valid code file (.py, .js, .java, etc.)');
        event.target.value = ''; // Reset file input
    }
}

// Display the generated FRD
function displayResult(content) {
    frdContentElement.textContent = content;
    resultElement.style.display = 'block';
    showSuccess('FRD generated successfully!');
}

// Copy FRD to clipboard
function copyToClipboard() {
    const text = frdContentElement.textContent;
    navigator.clipboard.writeText(text).then(() => {
        showToast('Copied to clipboard!');
    }).catch(err => {
        console.error('Failed to copy text: ', err);
        showError('Failed to copy to clipboard');
    });
}

// Download FRD as text file
function downloadAsText(content, filename = 'frd-document.txt') {
    const text = content || frdContentElement.textContent;
    const element = document.createElement('a');
    element.setAttribute('href', 'data:text/plain;charset=utf-8,' + encodeURIComponent(text));
    element.setAttribute('download', filename);
    element.style.display = 'none';
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
}

// Download FRD as PDF (placeholder)
function downloadAsPdf() {
    showToast('PDF download will be available soon!');
}

// Set loading state
function setLoading(isLoading) {
    if (isLoading) {
        loadingElement.style.display = 'flex';
        generateBtn.disabled = true;
        generateBtn.textContent = 'Generating...';
    } else {
        loadingElement.style.display = 'none';
        generateBtn.disabled = false;
        generateBtn.textContent = 'Generate FRD';
    }
}

// Show error message
function showError(message) {
    // Create or update error message element
    let errorElement = document.getElementById('error-message');
    if (!errorElement) {
        errorElement = document.createElement('div');
        errorElement.id = 'error-message';
        errorElement.className = 'error-message';
        document.querySelector('.container').insertBefore(errorElement, document.querySelector('.tabs').nextSibling);
    }
    errorElement.textContent = message;
    errorElement.style.display = 'block';
    
    // Auto-hide after 5 seconds
    setTimeout(() => {
        errorElement.style.display = 'none';
    }, 5000);
}

// Show success message
function showSuccess(message) {
    // Create or update success message element
    let successElement = document.getElementById('success-message');
    if (!successElement) {
        successElement = document.createElement('div');
        successElement.id = 'success-message';
        successElement.className = 'success-message';
        document.querySelector('.container').insertBefore(successElement, document.querySelector('.tabs').nextSibling);
    }
    successElement.textContent = message;
    successElement.style.display = 'block';
    
    // Auto-hide after 3 seconds
    setTimeout(() => {
        successElement.style.display = 'none';
    }, 3000);
}

// Show toast message
function showToast(message) {
    // Create or update toast element
    let toast = document.getElementById('toast-message');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'toast-message';
        toast.className = 'toast-message';
        document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.style.display = 'block';
    
    // Auto-hide after 3 seconds
    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => {
            toast.style.display = 'none';
            toast.style.opacity = '1';
            document.body.removeChild(toast);
        }, 300);
    }, 3000);
}

// Auto-populate test case generator with FRD content
function setupTestGeneratorWithFRD() {
    const frdContent = document.getElementById('frdContent').textContent;
    const frdInput = document.getElementById('frdInput');
    if (frdContent && frdInput) {
        frdInput.value = frdContent;
    }
}

// Set up file upload container
const fileUploadContainer = document.querySelector('.file-upload-container');
if (fileUploadContainer) {
    // Drag and drop functionality
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        fileUploadContainer.addEventListener(eventName, preventDefaults, false);
    });

    function preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }

    // Highlight drop area when item is dragged over it
    ['dragenter', 'dragover'].forEach(eventName => {
        fileUploadContainer.addEventListener(eventName, highlight, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        fileUploadContainer.addEventListener(eventName, unhighlight, false);
    });

    function highlight() {
        fileUploadContainer.classList.add('highlight');
    }

    function unhighlight() {
        fileUploadContainer.classList.remove('highlight');
    }

    // Handle dropped files
    fileUploadContainer.addEventListener('drop', handleDrop, false);

    function handleDrop(e) {
        const dt = e.dataTransfer;
        const files = dt.files;
        const fileInput = document.getElementById('codeFile');
        fileInput.files = files;
        
        // Update file name display
        const fileName = files.length ? files[0].name : 'No file selected';
        document.getElementById('fileName').textContent = fileName;
        
        // Auto-populate the textarea
        if (files.length) {
            const event = { target: { files: files } };
            handleFileUpload(event);
        }
    }
}

// File input change handler
document.getElementById('codeFile').addEventListener('change', function(e) {
    const fileName = e.target.files.length ? e.target.files[0].name : 'No file selected';
    document.getElementById('fileName').textContent = fileName;
    
    // Auto-populate the textarea if it's a text file
    if (e.target.files.length) {
        handleFileUpload(e);
    }
});