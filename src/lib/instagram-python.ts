import { spawn } from 'child_process';
import path from 'path';

interface AutomationResult {
  success: boolean;
  link?: string;
  creator?: string;
  error?: string;
}

/**
 * Run Instagram automation using the Python instagrapi script
 * Uses session ID from browser cookies - no username/password needed
 * Streams logs in real-time to the console
 */
export async function fetchInstagramLinkPython(
  reelUrl: string,
  keyword: string
): Promise<AutomationResult> {
  const scriptPath = path.join(process.cwd(), 'scripts', 'instagram_bot.py');

  return new Promise((resolve) => {
    console.log('\n========================================');
    console.log('INSTAGRAM AUTOMATION STARTED');
    console.log('========================================');
    console.log('Script path:', scriptPath);
    console.log('Reel URL:', reelUrl);
    console.log('Keyword:', keyword);
    console.log('----------------------------------------');

    // Spawn Python process to stream output in real-time
    const pythonProcess = spawn('python', [scriptPath, reelUrl, keyword], {
      timeout: 180000, // 3 minute timeout
    });

    let stdout = '';
    let stderr = '';

    // Stream stderr (logs) in real-time
    pythonProcess.stderr.on('data', (data) => {
      const output = data.toString();
      stderr += output;
      // Print each line with prefix for visibility
      output.split('\n').forEach((line: string) => {
        if (line.trim()) {
          console.log('[PYTHON]', line);
        }
      });
    });

    // Collect stdout (JSON result)
    pythonProcess.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    // Handle process completion
    pythonProcess.on('close', (code) => {
      console.log('----------------------------------------');
      console.log('Python process exited with code:', code);

      if (stdout.trim()) {
        try {
          const result = JSON.parse(stdout.trim());
          console.log('Result:', result.success ? 'SUCCESS' : 'FAILED');
          if (result.link) {
            console.log('Link found:', result.link);
          }
          if (result.error) {
            console.log('Error:', result.error);
          }
          console.log('========================================\n');
          resolve(result);
          return;
        } catch (e) {
          console.error('Failed to parse JSON output:', stdout);
        }
      }

      console.log('========================================\n');
      resolve({
        success: false,
        error: stderr || 'Python automation failed with no output'
      });
    });

    // Handle errors
    pythonProcess.on('error', (error) => {
      console.error('Failed to start Python process:', error);
      console.log('========================================\n');
      resolve({
        success: false,
        error: `Failed to start Python process: ${error.message}`
      });
    });
  });
}
