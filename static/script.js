document.addEventListener('DOMContentLoaded', function() {
    const form = document.getElementById('frdForm');
    const loading = document.getElementById('loading');
    const result = document.getElementById('result');
    const frdContent = document.getElementById('frdContent');
    const copyBtn = document.getElementById('copyBtn');

    form.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        // Show loading state
        loading.style.display = 'block';
        result.style.display = 'none';
        
        try {
            const data = {
                projectName: document.getElementById('projectName').value,
                projectDescription: document.getElementById('projectDescription').value,
                stakeholders: document.getElementById('stakeholders').value,
                objectives: document.getElementById('objectives').value,
                constraints: document.getElementById('constraints').value,
                technologies: document.getElementById('technologies').value
            };

            const response = await fetch('/generate', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(data)
            });

            const resultData = await response.json();
            
            if (resultData.success) {
                frdContent.textContent = resultData.frd;
                result.style.display = 'block';
            } else {
                alert('Failed to generate FRD: ' + (resultData.error || 'Unknown error'));
            }
        } catch (error) {
            console.error('Error:', error);
            alert('An error occurred while generating the FRD');
        } finally {
            loading.style.display = 'none';
        }
    });

    // Copy to clipboard functionality
    copyBtn.addEventListener('click', function() {
        const textArea = document.createElement('textarea');
        textArea.value = frdContent.textContent;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
        
        const originalText = copyBtn.textContent;
        copyBtn.textContent = 'Copied!';
        setTimeout(() => {
            copyBtn.textContent = originalText;
        }, 2000);
    });
});